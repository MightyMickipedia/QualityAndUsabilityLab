"""Shared code for the judge runs: API calls, rate limits, model presets, JSONL files.

Only the Python standard library. Used by run_judge.py (pairwise A/B) and can be used by the
1-7 rating flow too, so both log calls the same way.
"""
import hashlib
import http.client
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from collections import deque
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PAIRS_DIR = ROOT / "data" / "judge"
RUNS_DIR = ROOT / "data" / "judge_runs"
PROMPTS_DIR = Path(__file__).resolve().parent / "prompts"

ACADEMIC_CLOUD = "https://chat-ai.academiccloud.de/v1"
BLABLADOR = "https://api.blablador.fz-juelich.de/v1"
BLABLADOR_LIMITS = {"min_interval": 3.5, "per_hour": 1000, "per_day": 20000}

# One preset per judge, so all three runners send exactly the same request.
# "body" is added to every request. Check the thinking setting with a pilot (see README).
PRESETS = {
    "gemma": {"model": "gemma-4-31b-it", "base_url": ACADEMIC_CLOUD,
              "body": {"chat_template_kwargs": {"enable_thinking": False}}},
    "qwen": {"model": "qwen3.8-27b", "base_url": ACADEMIC_CLOUD,
             "body": {"chat_template_kwargs": {"enable_thinking": False}}},
    # Mistral Large 4 may not allow thinking to be switched off. The pilot shows it (thinking_leak).
    "mistral": {"model": "mistral-large-4-1t-a52b", "base_url": ACADEMIC_CLOUD,
                "body": {"chat_template_kwargs": {"enable_thinking": False}}},
    # Blablador. Limit there: 20 calls a minute per model, no daily cap. Judge 3 is bienenelfe (thinking can be
    # switched off and on). apertus is not used: it has no thinking mode.
    "apertus": {"model": "alias-apertus", "base_url": BLABLADOR, "limits": BLABLADOR_LIMITS,
                "body": {"chat_template_kwargs": {"enable_thinking": False}}},
    "bienenelfe": {"model": "alias-bienenelfe-1.1", "base_url": BLABLADOR, "limits": BLABLADOR_LIMITS,
                   "body": {"chat_template_kwargs": {"enable_thinking": False}}},
}

# Academic Cloud limits for a new key: 10 per 10 s, 400 per hour, 800 per day. We stay a little under them,
# so retries still fit. The limiter remembers past calls per key across runs (file outside the repo).
DEFAULT_MIN_INTERVAL = 1.5   # seconds between calls
PER_10S = 8                  # the service allows 10 per 10 s; it counts a bit differently than we do
DEFAULT_PER_HOUR = 380
DEFAULT_PER_DAY = 790
STATE_DIR = Path.home() / ".cache" / "qu_judge"


def clean(text: str) -> str:
    """Remove the web-interface tags from the dataset texts if there are any."""
    text = re.sub(r"<br\s*/?>", "\n", text or "")
    text = re.sub(r"</?[a-zA-Z][^>]*>", "", text)
    return re.sub(r"\n{3,}", "\n\n", text).strip()


def load_jsonl(path: Path) -> list:
    if not Path(path).exists():
        return []
    with open(path, encoding="utf-8") as f:
        return [json.loads(line) for line in f if line.strip()]


def repair_tail(path: Path) -> None:
    """If a run was killed while writing, the last line may be cut off. Remove that line only."""
    if not path.exists() or path.stat().st_size == 0:
        return
    text = path.read_text(encoding="utf-8")
    if text.endswith("\n"):
        return
    head, _, tail = text.rpartition("\n")
    try:
        json.loads(tail)
        path.write_text(text + "\n", encoding="utf-8")
    except json.JSONDecodeError:
        print(f"  removed a cut-off last line from {path.name}", file=sys.stderr)
        path.write_text(head + "\n" if head else "", encoding="utf-8")


def append_jsonl(path: Path, record: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "a", encoding="utf-8") as f:
        f.write(json.dumps(record, ensure_ascii=False) + "\n")


def sha(text: str, n: int = 12) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()[:n]


def fill(template: str, **values) -> str:
    """Replace {name} placeholders. Other braces in the template stay as they are."""
    for key, val in values.items():
        template = template.replace("{" + key + "}", val)
    return template


def judge_config(preset: str | None) -> dict:
    """Preset values, overridden by LLM_MODEL / LLM_BASE_URL if set. The key always comes from LLM_API_KEY."""
    cfg = dict(PRESETS.get(preset, {"model": "", "base_url": ACADEMIC_CLOUD, "body": {}}))
    cfg["model"] = os.environ.get("LLM_MODEL") or cfg["model"]
    cfg["base_url"] = os.environ.get("LLM_BASE_URL") or cfg["base_url"]
    cfg["api_key"] = os.environ.get("LLM_API_KEY", "") or _key_from_file(cfg["base_url"])
    cfg["preset"] = preset or "custom"
    return cfg


# Optional: keys kept in files outside the repo, so you don't have to export them every time.
# Used only when LLM_API_KEY is not set. Folder: $QU_KEYS_DIR, default ~/.config/qu-keys (chmod 700, files 600).
KEY_FILES = {ACADEMIC_CLOUD: "academic_cloud.key", BLABLADOR: "blablador.key"}


def _key_from_file(base_url: str) -> str:
    name = KEY_FILES.get(base_url.rstrip("/"))
    if not name:
        return ""
    path = Path(os.environ.get("QU_KEYS_DIR", Path.home() / ".config" / "qu-keys")) / name
    try:
        return path.read_text().strip()
    except OSError:
        return ""


class FatalAPIError(Exception):
    """Wrong key, unknown model, bad request, daily quota used up. Retrying won't help, so the run stops."""


class RateLimiter:
    """Keeps a gap between calls and caps per rolling hour and day. Counts retries too.

    The times of past calls are saved per key (only a hash of the key) in ~/.cache/qu_judge/, so a new
    run right after another one still respects the hourly and daily limits.
    """

    def __init__(self, api_key: str = "", min_interval: float = DEFAULT_MIN_INTERVAL,
                 per_hour: int = DEFAULT_PER_HOUR, per_day: int = DEFAULT_PER_DAY):
        self.min_interval, self.per_hour, self.per_day = min_interval, per_hour, per_day
        self.path = STATE_DIR / f"{sha(api_key)}.json" if api_key else None
        self.sent = deque()
        if self.path and self.path.exists():
            try:
                self.sent = deque(t for t in json.loads(self.path.read_text()) if time.time() - t < 86400)
            except (ValueError, TypeError):
                pass
        self.last = self.sent[-1] if self.sent else 0.0

    def _save(self) -> None:
        if self.path:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            self.path.write_text(json.dumps(list(self.sent)))

    def wait(self) -> None:
        now = time.time()
        while self.sent and now - self.sent[0] > 86400:
            self.sent.popleft()
        if len(self.sent) >= self.per_day:
            free = time.strftime("%H:%M", time.localtime(self.sent[0] + 86400))
            raise FatalAPIError(f"daily limit of this key reached ({self.per_day} calls in 24 h). "
                                f"Run the same command again after {free}.")
        last_hour = [t for t in self.sent if now - t <= 3600]
        if len(last_hour) >= self.per_hour:
            pause = 3600 - (now - last_hour[0]) + 1
            print(f"  hourly limit ({self.per_hour}) reached, pausing {pause / 60:.0f} min", file=sys.stderr)
            time.sleep(pause)
        last_10s = [t for t in self.sent if time.time() - t <= 10]
        if len(last_10s) >= PER_10S:
            time.sleep(10 - (time.time() - last_10s[0]) + 0.2)
        gap = self.min_interval - (time.time() - self.last)
        if gap > 0:
            time.sleep(gap)
        self.last = time.time()
        self.sent.append(self.last)
        self._save()


def _text(content) -> str:
    """Most APIs return a string; some return a list of parts or nothing."""
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        return "".join(p.get("text", "") for p in content if isinstance(p, dict))
    return ""


def chat(prompt: str, cfg: dict, limiter: RateLimiter, temperature: float = 0.0, max_tokens: int = 32,
         retries: int = 5, failures: Path | None = None) -> dict:
    """One chat call. Returns content plus the metadata we log.

    Retries only network trouble, rate limits (429) and server errors (5xx). A wrong or strange answer
    is returned as it is, never retried. Failed attempts go to `failures` (JSONL) if given.
    """
    body = {"model": cfg["model"], "temperature": temperature, "max_tokens": max_tokens,
            "messages": [{"role": "user", "content": prompt}], **cfg.get("body", {})}
    data_bytes = json.dumps(body).encode()
    url = cfg["base_url"].rstrip("/") + "/chat/completions"
    headers = {"Content-Type": "application/json", "Authorization": f"Bearer {cfg['api_key']}"}
    for attempt in range(1, retries + 1):
        limiter.wait()
        started = time.time()
        err, wait = None, 5 * attempt
        try:
            with urllib.request.urlopen(urllib.request.Request(url, data=data_bytes, headers=headers),
                                        timeout=180) as resp:
                data = json.load(resp)
            if data.get("error"):  # some providers answer 200 with an error inside
                raise FatalAPIError(f"API error: {data['error']}")
            if not isinstance(data.get("choices"), list) or not data["choices"]:
                raise KeyError("no choices in the answer")
            choice = data["choices"][0]
            msg = choice.get("message") or {}
            return {
                "content": _text(msg.get("content")),
                "reasoning": _text(msg.get("reasoning_content") or msg.get("reasoning")),
                "finish_reason": choice.get("finish_reason"),
                "usage": data.get("usage") or {},
                "returned_model": data.get("model"),
                "latency_s": round(time.time() - started, 2),
                "attempts": attempt,
            }
        except urllib.error.HTTPError as e:
            detail = e.read().decode("utf-8", "replace")[:500]
            err = f"HTTP {e.code}: {detail}"
            if e.code == 429:
                try:
                    wait = int(float(e.headers.get("Retry-After", "").strip()))
                except ValueError:
                    wait = 30 * attempt
                if any(w in detail.lower() for w in ("day", "daily", "24h", "tag")) or wait > 3600:
                    raise FatalAPIError(f"daily limit reached, run again tomorrow ({err})")
            elif e.code not in (500, 502, 503, 504):
                raise FatalAPIError(err)
        except (urllib.error.URLError, http.client.HTTPException, ConnectionError, TimeoutError,
                KeyError, IndexError, json.JSONDecodeError) as e:
            err = f"{type(e).__name__}: {e}"
        if failures:
            append_jsonl(failures, {"time": time.strftime("%Y-%m-%dT%H:%M:%S"), "model": cfg["model"],
                                    "attempt": attempt, "error": err})
        if attempt == retries:
            if err.startswith("HTTP 429"):  # still rate-limited: stop instead of hammering the next pair
                raise FatalAPIError(f"still rate-limited after {retries} tries, run again later ({err})")
            raise RuntimeError(f"no answer after {retries} tries: {err}")
        print(f"  {err[:120]} - waiting {wait}s, then retry {attempt + 1}/{retries}", file=sys.stderr)
        time.sleep(wait)


THINK_TAGS = re.compile(r"<\s*/?\s*(think|thinking|thought|reasoning)\b", re.I)


def thinking_leak(result: dict) -> bool:
    """True if there are signs that the model reasoned although thinking should be off."""
    usage = result.get("usage") or {}
    details = usage.get("completion_tokens_details") or {}
    return bool(result.get("reasoning")
                or THINK_TAGS.search(result.get("content") or "")
                or (details.get("reasoning_tokens") or 0) > 0
                or (result.get("finish_reason") == "length" and not (result.get("content") or "").strip()))
