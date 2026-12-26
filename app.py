
import json
import re
import time
import secrets
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs, urljoin
import os
import tempfile
import requests
from html.parser import HTMLParser

HOST = "127.0.0.1"
PORT = 8765
IMAGE_ALLOWED_HOSTS = {
    "digimoviez.com"
}

IMAGE_MAX_SIZE = 15 * 1024 * 1024
IMAGE_TIMEOUT = 20
BASE_URL = "https://digimoviez.com"
LOGIN_URL = BASE_URL + "/account/login/"
AJAX_URL = BASE_URL + "/wp-admin/admin-ajax.php"
DASHBOARD_URL = BASE_URL + "/dashboard/"
trailer_tokens = {}
trailer_tokens_lock = threading.Lock()
TRAILER_TOKEN_TTL = 10 * 60
sessions = {}
sessions_lock = threading.Lock()
SESSION_TTL = 30 * 24 * 60 * 60

SESSION_FILE = "/opt/digimoviez-session/sessions.json"

USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36"


def fetch_movie_play_sources(item, movie_id):
   
    if not item.get("logged_in"):
        raise PermissionError("User is not logged in")

    play_url = f"{BASE_URL}/play/{movie_id}/"

    response = item["http"].get(
        play_url,
        headers={
            "Referer": BASE_URL + "/",
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
        },
        timeout=35
    )

    response.raise_for_status()

    if "account/login" in response.url.lower():
        item["logged_in"] = False
        raise PermissionError("Login session expired")

    playlist_match = re.search(r"\bplaylist\s*:\s*", response.text)

    if not playlist_match:
        raise ValueError("JWPlayer playlist not found")

    raw_playlist = response.text[playlist_match.end():].lstrip()
    playlist, _ = json.JSONDecoder().raw_decode(raw_playlist)

    if not isinstance(playlist, list) or not playlist:
        raise ValueError("JWPlayer playlist is empty")

    jw_sources = playlist[0].get("sources") or []

    if not jw_sources:
        raise ValueError("JWPlayer sources not found")

    result = []

    for source_index, jw_source in enumerate(jw_sources):
        source_url = jw_source.get("file") or jw_source.get("src")

        if not source_url:
            continue

        source_url = urljoin(response.url, source_url)
        source_path = urlparse(source_url).path.lower()

        if source_path.endswith((".mp4", ".mkv", ".webm", ".avi", ".mov")):
            filename_quality = re.search(
                r"(2160|1440|1080|720|576|540|480|360)p",
                source_url,
                re.IGNORECASE
            )

            label = (
                jw_source.get("label") or
                (
                    filename_quality.group(0)
                    if filename_quality else "پخش مستقیم"
                )
            )

            result.append({
                "label": label,
                "quality": label,
                "resolution": "",
                "hls_level": -1,
                "url": source_url,
                "playable": True
            })

            continue

        master_url = source_url

        master_response = item["http"].get(
            master_url,
            headers={
                "Referer": response.url,
                "Accept": "application/vnd.apple.mpegurl,application/x-mpegURL,*/*"
            },
            timeout=30
        )

        master_response.raise_for_status()

        
        lines = master_response.text.splitlines()
        variants = []
        level_index = 0

        for index, line in enumerate(lines):
            line = line.strip()

            if not line.startswith("#EXT-X-STREAM-INF:"):
                continue

            variant_url = ""

            for next_index in range(index + 1, len(lines)):
                candidate = lines[next_index].strip()

                if candidate and not candidate.startswith("#"):
                    variant_url = urljoin(
                        master_response.url,
                        candidate
                    )
                    break

            if not variant_url:
                continue

            resolution_match = re.search(
                r"RESOLUTION=(\d+)x(\d+)",
                line
            )

            if resolution_match:
                width = int(resolution_match.group(1))
                height = int(resolution_match.group(2))

                if height >= 900:
                    label = "1080p"
                elif height >= 650:
                    label = "720p"
                elif height >= 400:
                    label = "480p"
                else:
                    label = str(height) + "p"

                resolution = f"{width}x{height}"
            else:
                label = "کیفیت " + str(level_index + 1)
                resolution = ""

            variants.append({
                "label": label,
                "quality": label,
                "resolution": resolution,
                "hls_level": level_index,
                "url": master_response.url,
                "playable": True
            })

            level_index += 1

        if variants:
            result.extend(variants)
        else:
            result.append({
                "label": jw_source.get("label") or "پخش خودکار",
                "quality": "Auto",
                "resolution": "",
                "hls_level": -1,
                "url": master_response.url,
                "playable": True
            })

    unique = []
    seen = set()

    for source in result:
        source_key = (
            source.get("url"),
            source.get("hls_level")
        )

        if not source.get("url") or source_key in seen:
            continue

        seen.add(source_key)
        unique.append(source)
    return unique

def save_sessions():
    try:
        records = []

        with sessions_lock:
            for session_id, item in sessions.items():
                if not item.get("logged_in"):
                    continue

                cookies = []

                for cookie in item["http"].cookies:
                    cookies.append({
                        "name": cookie.name,
                        "value": cookie.value,
                        "domain": cookie.domain,
                        "path": cookie.path,
                        "secure": cookie.secure,
                        "expires": cookie.expires,
                        "rest": cookie._rest
                    })

                records.append({
                    "session_id": session_id,
                    "cookies": cookies,
                    "created_at": item["created_at"],
                    "last_used": item["last_used"],
                    "logged_at": item.get("logged_at", time.time())
                })

        directory = os.path.dirname(SESSION_FILE)
        os.makedirs(directory, exist_ok=True)

        fd, temp_path = tempfile.mkstemp(
            prefix="sessions_",
            suffix=".tmp",
            dir=directory
        )

        try:
            with os.fdopen(fd, "w", encoding="utf-8") as file:
                json.dump(records, file, ensure_ascii=False)

            os.chmod(temp_path, 0o600)
            os.replace(temp_path, SESSION_FILE)
            os.chmod(SESSION_FILE, 0o600)

        finally:
            if os.path.exists(temp_path):
                os.remove(temp_path)

        print("[SESSION] Saved", len(records), "sessions")

    except Exception as exc:
        print("[SESSION SAVE ERROR]", repr(exc))


def load_sessions():
    if not os.path.exists(SESSION_FILE):
        print("[SESSION] No saved sessions")
        return

    try:
        with open(SESSION_FILE, "r", encoding="utf-8") as file:
            records = json.load(file)

        restored = 0
        now = time.time()

        for record in records:
            session_id = record.get("session_id")
            created_at = float(record.get("created_at", 0))
            last_used = float(record.get("last_used", created_at))

            if not session_id:
                continue

            if now - last_used > SESSION_TTL:
                continue

            upstream = requests.Session()

            upstream.headers.update({
                "User-Agent": USER_AGENT,
                "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
            })

            for cookie in record.get("cookies", []):
                try:
                    upstream.cookies.set(
                        cookie["name"],
                        cookie["value"],
                        domain=cookie.get("domain") or None,
                        path=cookie.get("path") or "/",
                        secure=cookie.get("secure", False),
                        expires=cookie.get("expires"),
                        rest=cookie.get("rest") or {}
                    )
                except Exception as exc:
                    print("[COOKIE RESTORE ERROR]", repr(exc))

            if not list(upstream.cookies):
                continue

            sessions[session_id] = {
                "http": upstream,
                "nonce": None,
                "qr_token": None,
                "qr_url": None,
                "created_at": created_at,
                "last_used": last_used,
                "logged_at": record.get("logged_at", last_used),
                "logged_in": True
            }

            restored += 1

        print("[SESSION] Restored", restored, "sessions")

    except Exception as exc:
        print("[SESSION LOAD ERROR]", repr(exc))

def extract_nonce(html):
    patterns = [
        r"var\s+nonce\s*=\s*['\"]([a-f0-9]+)['\"]",
        r"security\s*:\s*['\"]([a-f0-9]+)['\"]",
        r"['\"]nonce['\"]\s*:\s*['\"]([a-f0-9]+)['\"]",
    ]

    for pattern in patterns:
        match = re.search(pattern, html, re.I)
        if match:
            return match.group(1)

    return None


def get_session(session_id):
    with sessions_lock:
        item = sessions.get(session_id)

        if not item:
            return None

        if time.time() - item["last_used"] > SESSION_TTL:
            del sessions[session_id]
            return None

        item["last_used"] = time.time()
        return item


def extract_series_mv_data(html):
    marker = "window.SeriesMVData"
    start = html.find(marker)

    if start < 0:
        raise ValueError("SeriesMVData not found in page")

    equal = html.find("=", start + len(marker))

    if equal < 0:
        raise ValueError("Invalid SeriesMVData declaration")

    raw = html[equal + 1:].lstrip()
    data, _ = json.JSONDecoder().raw_decode(raw)

    if not isinstance(data, dict):
        raise ValueError("Invalid SeriesMVData object")

    return data


class SeriesPageParser(HTMLParser):
    VOID_TAGS = {
        "area", "base", "br", "col", "embed", "hr", "img",
        "input", "link", "meta", "param", "source", "track", "wbr"
    }

    def __init__(self):
        HTMLParser.__init__(self, convert_charrefs=True)
        self.stack = []
        self.item_depth = None
        self.current = None
        self.capture = None
        self.capture_tag = None
        self.capture_parts = []
        self.items = []

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        classes = (attributes.get("class") or "").split()
        parent_classes = []

        for _, parent_class_list in self.stack:
            parent_classes.extend(parent_class_list)

        if (
            tag == "div" and
            "item_row_series" in classes and
            "parent_item" in classes and
            self.current is None
        ):
            self.item_depth = len(self.stack)
            self.current = {
                "season_key": None,
                "label": "",
                "quality": "",
                "episode_count": 0,
                "items": []
            }

        if self.current is not None:
            if tag == "h3" and "title_row" in parent_classes:
                self.capture = "season"
                self.capture_tag = tag
                self.capture_parts = []

            elif tag == "h3" and "head_left_side" in parent_classes:
                self.capture = "quality"
                self.capture_tag = tag
                self.capture_parts = []

            elif tag == "b" and "title_row" in parent_classes:
                self.capture = "count"
                self.capture_tag = tag
                self.capture_parts = []

            elif tag == "a" and "partlink" in classes:
                href = attributes.get("href") or ""
                title = attributes.get("title") or ""

                if href:
                    episode_match = re.search(
                        r"(?:قسمت|episode)\s*(\d+)",
                        title,
                        re.IGNORECASE
                    )

                    episode_number = (
                        int(episode_match.group(1))
                        if episode_match else len(self.current["items"]) + 1
                    )

                    self.current["items"].append({
                        "title": f"قسمت {episode_number}",
                        "download_url": href,
                        "playable": False,
                        "sources": [],
                        "captions": []
                    })

        if tag not in self.VOID_TAGS:
            self.stack.append((tag, classes))

    def handle_data(self, data):
        if self.capture:
            self.capture_parts.append(data)

    def handle_endtag(self, tag):
        if self.capture and tag == self.capture_tag:
            value = " ".join(" ".join(self.capture_parts).split())

            if self.capture == "season":
                match = re.search(r"(\d+)", value)
                if match:
                    self.current["season_key"] = int(match.group(1))
                self.current["label"] = value

            elif self.capture == "quality":
                self.current["quality"] = value

            elif self.capture == "count":
                match = re.search(r"(\d+)", value)
                if match:
                    self.current["episode_count"] = int(match.group(1))

            self.capture = None
            self.capture_tag = None
            self.capture_parts = []

        if not self.stack:
            return

        current_tag, current_classes = self.stack[-1]

        if (
            self.current is not None and
            len(self.stack) == self.item_depth + 1 and
            tag == current_tag and
            "item_row_series" in current_classes
        ):
            season = self.current

            if season["season_key"] is not None and season["quality"]:
                season["items"].sort(
                    key=lambda episode: int(
                        re.search(r"\d+", episode["title"]).group(0)
                    )
                )

                season["items"] = season["items"][:(
                    season["episode_count"] or len(season["items"])
                )]

                self.items.append(season)

            self.current = None
            self.item_depth = None
            self.capture = None
            self.capture_tag = None
            self.capture_parts = []

        self.stack.pop()


def fetch_series_page_data(item, post_id):
    if not item.get("logged_in"):
        raise PermissionError("User is not logged in")

    response = item["http"].get(
        BASE_URL + "/",
        params={"p": post_id},
        headers={
            "Referer": BASE_URL + "/",
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
        },
        timeout=35
    )

    response.raise_for_status()

    final_url = response.url.lower()

    if "account/login" in final_url or "wp-login.php" in final_url:
        item["logged_in"] = False
        raise PermissionError("Login session expired")

    parser = SeriesPageParser()
    parser.feed(response.text)
    parser.close()

    if not parser.items:
        raise ValueError("No series seasons found in page HTML")

    for season in parser.items:
        for episode in season["items"]:
            episode["download_url"] = urljoin(
                response.url,
                episode["download_url"]
            )

    return parser.items


class MovieQualityParser(HTMLParser):
    VOID_TAGS = {
        "area", "base", "br", "col", "embed", "hr", "img",
        "input", "link", "meta", "param", "source", "track", "wbr"
    }

    def __init__(self):
        HTMLParser.__init__(self, convert_charrefs=True)
        self.depth = 0
        self.item_depth = None
        self.current = None
        self.capture_label = False
        self.label_parts = []
        self.items = []

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        classes = (attributes.get("class") or "").split()

        if tag == "div" and "itemdl" in classes and self.current is None:
            self.current = {
                "label": "",
                "download_url": ""
            }
            self.item_depth = self.depth

        if self.current is not None:
            if tag == "h3" and not self.current["label"]:
                self.capture_label = True
                self.label_parts = []

            if tag == "a" and "btn_dl" in classes:
                href = attributes.get("href") or ""
                if href.startswith("http"):
                    self.current["download_url"] = href

        if tag not in self.VOID_TAGS:
            self.depth += 1

    def handle_data(self, data):
        if self.capture_label:
            self.label_parts.append(data)

    def handle_endtag(self, tag):
        if tag == "h3" and self.capture_label:
            self.capture_label = False
            self.current["label"] = " ".join(
                " ".join(self.label_parts).split()
            )

        if tag not in self.VOID_TAGS:
            self.depth = max(0, self.depth - 1)

        if (
            tag == "div" and
            self.current is not None and
            self.depth == self.item_depth
        ):
            label = self.current["label"]
            download_url = self.current["download_url"]

            if label and download_url:
                self.items.append({
                    "label": label,
                    "download_url": download_url
                })

            self.current = None
            self.item_depth = None


def fetch_movie_page_qualities(item, movie_id):
    if not item.get("logged_in"):
        raise PermissionError("User is not logged in")

    response = item["http"].get(
        BASE_URL + "/",
        params={"p": movie_id},
        headers={
            "Referer": BASE_URL + "/",
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
        },
        timeout=35
    )

    response.raise_for_status()

    final_url = response.url.lower()

    if "account/login" in final_url or "wp-login.php" in final_url:
        item["logged_in"] = False
        raise PermissionError("Login session expired")

    parser = MovieQualityParser()
    parser.feed(response.text)
    parser.close()

    unique = []
    seen = set()

    for quality in parser.items:
        label = quality["label"]
        download_url = urljoin(response.url, quality["download_url"])
        key = label.lower()

        if key in seen:
            continue

        seen.add(key)

        unique.append({
            "label": label,
            "quality": label,
            "url": download_url,
            "download_url": download_url,
            "fromPage": True,
            "playable": True
        })

    return unique

def fetch_series_mv_data(item, post_id, season_id=2, part_id=0):
    if not item.get("logged_in"):
        raise PermissionError("User is not logged in")

    url = f"{BASE_URL}/play_series/{post_id}"

    response = item["http"].get(
        url,
        params={
            "season_id": season_id,
            "part_id": part_id
        },
        headers={
            "Referer": BASE_URL + "/",
            "X-Requested-With": "XMLHttpRequest"
        },
        timeout=30
    )

    response.raise_for_status()

    final_url = response.url.lower()

    if "account/login" in final_url or "wp-login.php" in final_url:
        item["logged_in"] = False
        raise PermissionError("Login session expired")

    return extract_series_mv_data(response.text)


def get_series_season(data, season_key, quality_index=0):
    matches = [
        season for season in data.get("seasons", [])
        if str(season.get("season_key")) == str(season_key)
    ]

    if quality_index < 0 or quality_index >= len(matches):
        return None

    return matches[quality_index]


def json_response(handler, status, data):
    body = json.dumps(data, ensure_ascii=False).encode("utf-8")

    try:
        handler.send_response(status)
        handler.send_header("Content-Type", "application/json; charset=utf-8")
        handler.send_header("Content-Length", str(len(body)))
        handler.send_header("Cache-Control", "no-store")
        handler.end_headers()
        handler.wfile.write(body)
        handler.wfile.flush()
    except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, OSError) as error:
        print("[HTTP CLIENT DISCONNECTED]", repr(error))


class Handler(BaseHTTPRequestHandler):

    def log_message(self, fmt, *args):
        print("[HTTP]", fmt % args)

    def send_cors_options(self):
        self.send_response(204)
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_OPTIONS(self):
        self.send_cors_options()

    def read_json(self):
        try:
            length = int(self.headers.get("Content-Length", "0"))

            if length <= 0 or length > 16384:
                return {}

            raw = self.rfile.read(length)
            return json.loads(raw.decode("utf-8"))

        except Exception:
            return {}

    def do_POST(self):
        path = urlparse(self.path).path
        data = self.read_json()

        if path == "/session/create":
            self.create_session()
            return
    
        if path == "/session/poll":
            self.poll_session(data)
            return
        if path == "/session/trailer":
            self.create_trailer_stream(data)
            return
        json_response(self, 404, {
            "success": False,
            "error": "Endpoint not found"
        })

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path
        query = parse_qs(parsed.query)

        if path == "/session/image":
            self.proxy_image(query)
            return

        if path == "/session/subscription":
            self.subscription_status()
            return

        if path == "/session/series":
            self.series_data(query)
            return
        if path == "/session/subtitle":
            self.subtitle_file(query)
            return
        if path == "/session/play":
            self.play_episode(query)
            return
        
        if path == "/session/movie":
            self.movie_detail(query)
            return
        if path.startswith("/session/trailer/"):
            token = path.rsplit("/", 1)[-1]
            self.stream_trailer(token)
            return
        if path == "/health":
            json_response(self, 200, {
                "success": True,
                "service": "digimoviez-session"
            })
            return

        json_response(self, 404, {
            "success": False,
            "error": "Endpoint not found"
        })

    def create_session(self):
        try:
            upstream = requests.Session()

            upstream.headers.update({
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
                "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
            })

            response = upstream.get(
                LOGIN_URL,
                timeout=25
            )
            response.raise_for_status()

            nonce = extract_nonce(response.text)

            if not nonce:
                print("[QR] Nonce not found")

                json_response(self, 502, {
                    "success": False,
                    "error": "QR security nonce not found"
                })
                return

            result = upstream.post(
                AJAX_URL,
                data={
                    "action": "digi_qr_login_create",
                    "security": nonce
                },
                headers={
                    "Referer": LOGIN_URL,
                    "Origin": BASE_URL,
                    "X-Requested-With": "XMLHttpRequest"
                },
                timeout=25
            )

            result.raise_for_status()
            payload = result.json()

            if not payload.get("success"):
                json_response(self, 502, {
                    "success": False,
                    "error": "QR creation failed",
                    "details": payload.get("data")
                })
                return

            qr_data = payload.get("data") or {}
            qr_token = qr_data.get("token")
            qr_url = qr_data.get("url")

            if not qr_token or not qr_url:
                json_response(self, 502, {
                    "success": False,
                    "error": "Invalid QR response"
                })
                return

            session_id = secrets.token_urlsafe(32)

            with sessions_lock:
                sessions[session_id] = {
                    "http": upstream,
                    "nonce": nonce,
                    "qr_token": qr_token,
                    "qr_url": qr_url,
                    "created_at": time.time(),
                    "last_used": time.time(),
                    "logged_in": False
                }

            print("[QR] Session created")

            json_response(self, 200, {
                "success": True,
                "session_id": session_id,
                "qr_url": qr_url,
                "expires_in": qr_data.get("expires_in", 120)
            })

        except Exception as exc:
            print("[QR CREATE ERROR]", repr(exc))

            json_response(self, 502, {
                "success": False,
                "error": "Could not create QR session"
            })

    def poll_session(self, data):
        session_id = data.get("session_id")

        if not isinstance(session_id, str):
            json_response(self, 400, {
                "success": False,
                "error": "Missing session_id"
            })
            return

        item = get_session(session_id)

        if not item:
            json_response(self, 404, {
                "success": False,
                "error": "Session expired or not found"
            })
            return

        try:
            result = item["http"].post(
                AJAX_URL,
                data={
                    "action": "digi_qr_login_poll",
                    "security": item["nonce"],
                    "token": item["qr_token"]
                },
                headers={
                    "Referer": LOGIN_URL,
                    "Origin": BASE_URL,
                    "X-Requested-With": "XMLHttpRequest"
                },
                timeout=20
            )

            result.raise_for_status()
            payload = result.json()

            if not payload.get("success"):
                json_response(self, 502, {
                    "success": False,
                    "error": "QR polling failed"
                })
                return

            qr_data = payload.get("data") or {}
            status = qr_data.get("status")

            if status == "logged_in":
                item["logged_in"] = True
                item["logged_at"] = time.time()
                item["last_used"] = time.time()

                save_sessions()
                print("[QR] Login confirmed")

                json_response(self, 200, {
                    "success": True,
                    "status": "logged_in"
                })
                return

            if status == "pending":
                json_response(self, 200, {
                    "success": True,
                    "status": "pending"
                })
                return

            json_response(self, 200, {
                "success": True,
                "status": status or "unknown"
            })

        except Exception as exc:
            print("[QR POLL ERROR]", repr(exc))

            json_response(self, 502, {
                "success": False,
                "error": "QR polling request failed"
            })

    def proxy_image(self, query):
        image_url = query.get("url", [""])[0].strip()

        if not image_url:
            json_response(self, 400, {
                "success": False,
                "error": "Image URL is required"
            })
            return

        parsed = urlparse(image_url)
        hostname = (parsed.hostname or "").lower()

        allowed = any(
            hostname == domain or hostname.endswith("." + domain)
            for domain in IMAGE_ALLOWED_HOSTS
        )

        if parsed.scheme not in ("http", "https") or not allowed:
            json_response(self, 403, {
                "success": False,
                "error": "Image host is not allowed"
            })
            return

        try:
            response = requests.get(
                image_url,
                headers={
                    "User-Agent": USER_AGENT,
                    "Referer": BASE_URL + "/",
                    "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8"
                },
                timeout=IMAGE_TIMEOUT,
                allow_redirects=True,
                stream=True
            )

            response.raise_for_status()

            final_parsed = urlparse(response.url)
            final_hostname = (final_parsed.hostname or "").lower()

            final_allowed = any(
                final_hostname == domain or
                final_hostname.endswith("." + domain)
                for domain in IMAGE_ALLOWED_HOSTS
            )

            if final_parsed.scheme not in ("http", "https") or not final_allowed:
                response.close()
                self.send_error(403, "Image redirect host is not allowed")
                return

            content_type = response.headers.get(
                "Content-Type", ""
            ).split(";")[0].strip().lower()

            allowed_types = {
                "image/jpeg",
                "image/png",
                "image/webp",
                "image/gif",
                "image/avif",
                "image/bmp",
                "image/x-icon"
            }

            if content_type not in allowed_types:
                response.close()
                self.send_error(415, "Unsupported image type")
                return

            content_length = response.headers.get("Content-Length")

            if content_length:
                try:
                    if int(content_length) > IMAGE_MAX_SIZE:
                        response.close()
                        self.send_error(413, "Image is too large")
                        return
                except ValueError:
                    pass

            image_data = response.raw.read(IMAGE_MAX_SIZE + 1)
            response.close()

            if not image_data or len(image_data) > IMAGE_MAX_SIZE:
                self.send_error(413, "Image is empty or too large")
                return

            self.send_response(200)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(image_data)))
            self.send_header("Cache-Control", "public, max-age=86400")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()

            self.wfile.write(image_data)
            self.wfile.flush()

        except requests.RequestException as exc:
            print("[IMAGE PROXY ERROR]", repr(exc))

            self.send_error(502, "Unable to fetch image")

        except (BrokenPipeError, ConnectionResetError, OSError) as exc:
            print("[IMAGE CLIENT DISCONNECTED]", repr(exc))

    
    def series_data(self, query):
        session_id = self.headers.get("X-Session-ID", "")
        item = get_session(session_id)

        if not item:
            json_response(self, 401, {
                "success": False,
                "error": "Session expired"
            })
            return

        if not item.get("logged_in"):
            json_response(self, 401, {
                "success": False,
                "error": "Not logged in"
            })
            return

        try:
            post_id = int(query.get("post_id", ["0"])[0])

            if post_id <= 0:
                raise ValueError("Invalid post_id")

            seasons = fetch_series_page_data(item, post_id)

            json_response(self, 200, {
                "success": True,
                "postId": post_id,
                "defaultSeason": seasons[0]["season_key"],
                "defaultEpisode": 1,
                "seasons": [
                    {
                        "season_key": season["season_key"],
                        "label": season["label"],
                        "quality": season["quality"],
                        "episode_count": season["episode_count"],
                        "items": season["items"]
                    }
                    for season in seasons
                ]
            })

        except PermissionError as exc:
            json_response(self, 401, {
                "success": False,
                "error": str(exc)
            })

        except Exception as exc:
            print("[SERIES PAGE ERROR]", repr(exc))

            json_response(self, 502, {
                "success": False,
                "error": "Could not load series"
            })

    
    def play_episode(self, query):
        session_id = self.headers.get("X-Session-ID", "")
        item = get_session(session_id)

        if not item:
            json_response(self, 401, {
                "success": False,
                "error": "Session expired"
            })
            return

        if not item.get("logged_in"):
            json_response(self, 401, {
                "success": False,
                "error": "Not logged in"
            })
            return

        try:
            post_id = int(query.get("post_id", ["0"])[0])
            season_key = int(query.get("season_key", ["0"])[0])
            episode_number = int(query.get("episode", ["1"])[0])
            quality_index = int(query.get("quality_index", ["0"])[0])

            if post_id <= 0 or season_key < 0 or episode_number < 1 or quality_index < 0:
                raise ValueError("Invalid playback parameters")

            # Read the same season and quality data used by the series selector.
            seasons = fetch_series_page_data(item, post_id)

            matching_seasons = [
                season for season in seasons
                if season["season_key"] == season_key
            ]

            if quality_index >= len(matching_seasons):
                json_response(self, 404, {
                    "success": False,
                    "error": "Season or quality not found"
                })
                return

            selected_season = matching_seasons[quality_index]
            episodes = selected_season.get("items") or []

            if episode_number > len(episodes):
                json_response(self, 404, {
                    "success": False,
                    "error": "Episode not found"
                })
                return

            selected = episodes[episode_number - 1]
            download_url = selected.get("download_url", "")

            if not download_url:
                json_response(self, 404, {
                    "success": False,
                    "error": "Episode download link not found"
                })
                return

            quality = selected_season.get("quality", "")

            json_response(self, 200, {
                "success": True,
                "postId": post_id,
                "season_key": season_key,
                "episode": episode_number,
                "title": selected.get("title", ""),
                "sources": [{
                    "url": download_url,
                    "label": quality,
                    "quality": quality
                }],
                "captions": []
            })

        except PermissionError as exc:
            json_response(self, 401, {
                "success": False,
                "error": str(exc)
            })

        except Exception as exc:
            print("[PLAYBACK ERROR]", repr(exc))

            json_response(self, 502, {
                "success": False,
                "error": "Could not load playback"
            })

    def subtitle_file(self, query):
        session_id = self.headers.get("X-Session-ID", "")
        item = get_session(session_id)

        if not item or not item.get("logged_in"):
            json_response(self, 401, {
                "success": False,
                "error": "Session expired"
            })
            return

        subtitle_url = query.get("url", [""])[0].strip()
        parsed = urlparse(subtitle_url)
        hostname = (parsed.hostname or "").lower()

        allowed_host = (
            hostname == "digimoviez.com"
            or hostname.endswith(".digimoviez.com")
        )

        if (
            parsed.scheme != "https"
            or not allowed_host
            or not parsed.path.lower().endswith(".vtt")
        ):
            json_response(self, 403, {
                "success": False,
                "error": "Invalid subtitle URL"
            })
            return

        response = None

        try:
            response = item["http"].get(
                subtitle_url,
                headers={
                    "User-Agent": USER_AGENT,
                    "Referer": BASE_URL + "/",
                    "Accept": "text/vtt,text/plain,*/*"
                },
                timeout=(10, 25)
            )

            response.raise_for_status()

            final_url = urlparse(response.url)
            final_host = (final_url.hostname or "").lower()

            if (
                final_url.scheme != "https"
                or not (
                    final_host == "digimoviez.com"
                    or final_host.endswith(".digimoviez.com")
                )
            ):
                json_response(self, 403, {
                    "success": False,
                    "error": "Invalid subtitle redirect"
                })
                return

            subtitle_data = response.content

            if (
                not subtitle_data
                or len(subtitle_data) > 2 * 1024 * 1024
            ):
                json_response(self, 413, {
                    "success": False,
                    "error": "Subtitle file is empty or too large"
                })
                return

            if not subtitle_data.lstrip(
                b"\xef\xbb\xbf \r\n"
            ).startswith(b"WEBVTT"):
                json_response(self, 415, {
                    "success": False,
                    "error": "Invalid WebVTT file"
                })
                return

            self.send_response(200)
            self.send_header(
                "Content-Type",
                "text/vtt; charset=utf-8"
            )
            self.send_header(
                "Content-Length",
                str(len(subtitle_data))
            )
            self.send_header(
                "Cache-Control",
                "private, max-age=3600"
            )
            self.send_header(
                "X-Content-Type-Options",
                "nosniff"
            )
            self.end_headers()

            self.wfile.write(subtitle_data)
            self.wfile.flush()

        except requests.RequestException as exc:
            print("[SUBTITLE PROXY ERROR]", repr(exc))

            json_response(self, 502, {
                "success": False,
                "error": "Could not load subtitle"
            })

        except (BrokenPipeError, ConnectionResetError, OSError) as exc:
            print("[SUBTITLE CLIENT DISCONNECTED]", repr(exc))

        finally:
            if response is not None:
                response.close()

    def create_trailer_stream(self, data):
        session_id = self.headers.get("X-Session-ID", "")
        item = get_session(session_id)

        if not item or not item.get("logged_in"):
            json_response(self, 401, {
                "success": False,
                "error": "Session expired"
            })
            return

        try:
            post_id = int(data.get("post_id") or 0)
            if post_id <= 0:
                raise ValueError("Invalid post_id")

            response = item["http"].get(
                BASE_URL + "/",
                params={"p": post_id},
                headers={
                    "Referer": BASE_URL + "/",
                    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
                },
                timeout=35
            )
            response.raise_for_status()

            if "account/login" in response.url.lower():
                item["logged_in"] = False
                raise PermissionError("Login session expired")

            trailer_url = ""

            tags = re.findall(r"<[^>]+>", response.text)

            for tag in tags:
                if not re.search(
                    r'\bclass\s*=\s*["\'][^"\']*\bon_trailer_bottom\b',
                    tag,
                    re.I
                ):
                    continue

                match = re.search(
                    r'\bdata-trailerlink\s*=\s*["\']([^"\']+)',
                    tag,
                    re.I
                )

                if match:
                    trailer_url = match.group(1)
                    break

            trailer_url = trailer_url.replace("&amp;", "&")

            parsed_url = urlparse(trailer_url)

            if (
                parsed_url.scheme != "https"
                or parsed_url.hostname != "dl3.onlinedigi.top"
                or not parsed_url.path.lower().endswith(".mp4")
            ):
                json_response(self, 404, {
                    "success": False,
                    "error": "Trailer not found on movie page"
                })
                return

            token = secrets.token_urlsafe(32)

            with trailer_tokens_lock:
                trailer_tokens[token] = {
                    "session_id": session_id,
                    "url": trailer_url,
                    "created_at": time.time()
                }

            print("[TRAILER] Extracted from movie page:", post_id)

            json_response(self, 200, {
                "success": True,
                "stream_path": "/digimoviez-session/trailer/" + token
            })

        except PermissionError as exc:
            json_response(self, 401, {
                "success": False,
                "error": str(exc)
            })

        except Exception as exc:
            print("[TRAILER EXTRACT ERROR]", repr(exc))
            json_response(self, 502, {
                "success": False,
                "error": "Could not extract trailer"
            })

    def stream_trailer(self, token):
        with trailer_tokens_lock:
            entry = trailer_tokens.get(token)

            if not entry:
                json_response(self, 404, {
                    "success": False,
                    "error": "Trailer token not found"
                })
                return

            if time.time() - entry["created_at"] > TRAILER_TOKEN_TTL:
                del trailer_tokens[token]
                json_response(self, 410, {
                    "success": False,
                    "error": "Trailer token expired"
                })
                return

        item = get_session(entry["session_id"])

        if not item or not item.get("logged_in"):
            json_response(self, 401, {
                "success": False,
                "error": "Session expired"
            })
            return

        headers = {
            "Referer": BASE_URL + "/",
            "User-Agent": USER_AGENT,
            "Accept": "video/mp4,*/*",
            "Accept-Encoding": "identity"
        }

        client_range = self.headers.get("Range")
        if client_range:
            headers["Range"] = client_range

        upstream = None

        try:
            upstream = item["http"].get(
                entry["url"],
                headers=headers,
                stream=True,
                timeout=(20, 90)
            )

            upstream.raise_for_status()

            self.send_response(upstream.status_code)

            content_type = upstream.headers.get(
                "Content-Type",
                "video/mp4"
            )
            self.send_header("Content-Type", content_type)

            for header in (
                "Content-Length",
                "Content-Range",
                "Accept-Ranges"
            ):
                value = upstream.headers.get(header)
                if value:
                    self.send_header(header, value)

            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()

            for chunk in upstream.iter_content(chunk_size=64 * 1024):
                if not chunk:
                    continue

                self.wfile.write(chunk)
                self.wfile.flush()

        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            print("[TRAILER] Client disconnected")

        except Exception as exc:
            print("[TRAILER STREAM ERROR]", repr(exc))

        finally:
            if upstream is not None:
                upstream.close()

    
    def movie_detail(self, query):
        started_at = time.monotonic()
        current_stage = "session"

        session_id = self.headers.get("X-Session-ID", "")
        item = get_session(session_id)

        if not item:
            json_response(self, 401, {
                "success": False,
                "error": "Session expired"
            })
            return

        if not item.get("logged_in"):
            json_response(self, 401, {
                "success": False,
                "error": "Not logged in"
            })
            return

        try:
            movie_id = int(query.get("post_id", ["0"])[0])

            if movie_id <= 0:
                raise ValueError("Invalid movie_id")

            current_stage = "detail_api"
            detail_started_at = time.monotonic()

            url = BASE_URL + "/api/app/v1/get_movie_detail"

            response = item["http"].get(
                url,
                params={"movie_id": movie_id},
                headers={
                    "Referer": BASE_URL + "/",
                    "Origin": BASE_URL,
                    "X-Requested-With": "XMLHttpRequest",
                    "Accept": "application/json"
                },
                timeout=35
            )

            response.raise_for_status()

            final_url = response.url.lower()

            if "account/login" in final_url or "wp-login.php" in final_url:
                item["logged_in"] = False

                json_response(self, 401, {
                    "success": False,
                    "error": "Login session expired"
                })
                return

            data = response.json()

            if not isinstance(data, dict) or data.get("status") is not True:
                json_response(self, 502, {
                    "success": False,
                    "error": "Invalid movie detail response",
                    "details": data
                })
                return

            current_stage = "movie_qualities"

            try:
                page_qualities = fetch_movie_page_qualities(item, movie_id)
            except PermissionError:
                raise
            except Exception as quality_error:
                print("[MOVIE PAGE QUALITIES ERROR]", repr(quality_error))
                page_qualities = []

            current_stage = "play_sources"

            try:
                play_qualities = fetch_movie_play_sources(item, movie_id)
            except PermissionError:
                raise
            except Exception as quality_error:
                print("[MOVIE PLAY SOURCES ERROR]", repr(quality_error))
                play_qualities = []

            json_response(self, 200, {
                "success": True,
                "detail": data,
                "qualities": page_qualities,
                "play_qualities": play_qualities
            })

        except PermissionError as exc:

            json_response(self, 401, {
                "success": False,
                "error": str(exc)
            })

        except Exception as exc:
        
            json_response(self, 502, {
                "success": False,
                "error": "Could not load movie detail"
            })

        session_id = self.headers.get("X-Session-ID", "")
        item = get_session(session_id)

        if not item:
            json_response(self, 401, {
                "success": False,
                "error": "Session expired"
            })
            return

        if not item.get("logged_in"):
            json_response(self, 401, {
                "success": False,
                "error": "Not logged in"
            })
            return

        try:
            movie_id = int(query.get("post_id", ["0"])[0])

            if movie_id <= 0:
                raise ValueError("Invalid movie_id")

            url = BASE_URL + "/api/app/v1/get_movie_detail"

            response = item["http"].get(
                url,
                params={"movie_id": movie_id},
                headers={
                    "Referer": BASE_URL + "/",
                    "Origin": BASE_URL,
                    "X-Requested-With": "XMLHttpRequest",
                    "Accept": "application/json"
                },
                timeout=35
            )

            response.raise_for_status()

            final_url = response.url.lower()

            if "account/login" in final_url or "wp-login.php" in final_url:
                item["logged_in"] = False

                json_response(self, 401, {
                    "success": False,
                    "error": "Login session expired"
                })
                return

            data = response.json()

            if not isinstance(data, dict) or data.get("status") is not True:
                json_response(self, 502, {
                    "success": False,
                    "error": "Invalid movie detail response",
                    "details": data
                })
                return

            try:
                qualities = fetch_movie_play_sources(item, movie_id)
            except PermissionError:
                raise
            except Exception as quality_error:
               
                qualities = []

            json_response(self, 200, {
                "success": True,
                "detail": data,
                "qualities": qualities
            })

        except PermissionError as exc:
            json_response(self, 401, {
                "success": False,
                "error": str(exc)
            })

        except Exception as exc:
           
            json_response(self, 502, {
                "success": False,
                "error": "Could not load movie detail"
            })
            
        session_id = self.headers.get("X-Session-ID", "")
        item = get_session(session_id)

        if not item:
            json_response(self, 401, {
                "success": False,
                "error": "Session expired"
            })
            return

        if not item.get("logged_in"):
            json_response(self, 401, {
                "success": False,
                "error": "Not logged in"
            })
            return

        try:
            movie_id = int(query.get("post_id", ["0"])[0])

            if movie_id <= 0:
                raise ValueError("Invalid movie_id")

            url = BASE_URL + "/api/app/v1/get_movie_detail"

            response = item["http"].get(
                url,
                params={
                    "movie_id": movie_id
                },
                headers={
                    "Referer": BASE_URL + "/",
                    "Origin": BASE_URL,
                    "X-Requested-With": "XMLHttpRequest",
                    "Accept": "application/json"
                },
                timeout=35
            )

            response.raise_for_status()

            final_url = response.url.lower()

            if "account/login" in final_url or "wp-login.php" in final_url:
                item["logged_in"] = False

                json_response(self, 401, {
                    "success": False,
                    "error": "Login session expired"
                })
                return

            data = response.json()

            if not isinstance(data, dict) or data.get("status") is not True:
                json_response(self, 502, {
                    "success": False,
                    "error": "Invalid movie detail response",
                    "details": data
                })
                return

            json_response(self, 200, {
                "success": True,
                "detail": data
            })

        except PermissionError as exc:
            json_response(self, 401, {
                "success": False,
                "error": str(exc)
            })

        except Exception as exc:
         
            json_response(self, 502, {
                "success": False,
                "error": "Could not load movie detail"
            })

    def subscription_status(self):
        session_id = self.headers.get("X-Session-ID", "")
        item = get_session(session_id)

        if not item:
            json_response(self, 401, {
                "success": False,
                "status": "session_expired"
            })
            return

        if not item.get("logged_in"):
            json_response(self, 401, {
                "success": False,
                "status": "not_logged_in"
            })
            return

        try:
            response = item["http"].get(
                DASHBOARD_URL,
                timeout=25
            )

            response.raise_for_status()

            final_url = response.url.lower()
            html = response.text

            if "account/login" in final_url or "wp-login.php" in final_url:
                item["logged_in"] = False

                json_response(self, 200, {
                    "success": True,
                    "status": "not_logged_in"
                })
                return

            if re.search(
                r'class=["\'][^"\']*item_dashboard[^"\']*has_subscription',
                html,
                re.I
            ):
                match = re.search(
                    r'<div[^>]*class=["\'][^"\']*item_dashboard[^"\']*has_subscription[^"\']*["\'][^>]*>(.*?)</div>',
                    html,
                    re.I | re.S
                )

                details = {}

                if match:
                    block = match.group(1)

                    right = re.search(
                        r'<span[^>]*class=["\']right["\'][^>]*>(.*?)</span>',
                        block,
                        re.I | re.S
                    )

                    left = re.search(
                        r'<span[^>]*class=["\']left["\'][^>]*>(.*?)</span>',
                        block,
                        re.I | re.S
                    )

                    def clean(value):
                        value = re.sub(r"<[^>]+>", " ", value or "")
                        return re.sub(r"\s+", " ", value).strip()

                    details["message"] = clean(right.group(1)) if right else ""
                    details["expiry"] = clean(left.group(1)) if left else ""

                json_response(self, 200, {
                    "success": True,
                    "status": "active",
                    "subscription": details
                })
                return

            if re.search(r'class=["\'][^"\']*item_dashboard', html, re.I):
                json_response(self, 200, {
                    "success": True,
                    "status": "inactive"
                })
                return

            json_response(self, 200, {
                "success": True,
                "status": "unknown"
            })

        except Exception as exc:
         
            json_response(self, 502, {
                "success": False,
                "status": "error"
            })


def cleanup_sessions():
    while True:
        time.sleep(300)
        now = time.time()

        with sessions_lock:
            expired = [
                key for key, value in sessions.items()
                if now - value["last_used"] > SESSION_TTL
            ]

            for key in expired:
                del sessions[key]

        if expired:
            print("[CLEANUP] Removed", len(expired), "expired sessions")

        save_sessions()

if __name__ == "__main__":
    load_sessions()

    threading.Thread(
        target=cleanup_sessions,
        daemon=True
    ).start()

    print("DigiMoviez session service starting on", HOST, PORT)

    server = ThreadingHTTPServer((HOST, PORT), Handler)

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("[SERVER] Shutting down...")
    finally:
        save_sessions()
        server.server_close()