
(function () {
    "use strict";

    var SESSION_BASE = "http://138.124.53.174/digimoviez-session/";
    var STORAGE_KEY = "digimoviez_tv_session_v2";

    var overlay = null;
    var qrContainer = null;
    var statusElement = null;
    var timerElement = null;

    var activeSessionId = null;
    var pollTimer = null;
    var expiryTimer = null;

    var remaining = 120;
    var busy = false;
    var completed = false;
    var loginCallback = null;

    function request(method, url, data, callback, headers) {
        var xhr = new XMLHttpRequest();
        var finished = false;

        function finish(error, result, status) {
            if (finished) return;
            finished = true;
            callback(error, result, status, xhr);
        }

        xhr.open(method, url, true);
        xhr.withCredentials = true;
        xhr.timeout = 25000;

        if (headers) {
            for (var key in headers) {
                if (headers.hasOwnProperty(key)) {
                    xhr.setRequestHeader(key, headers[key]);
                }
            }
        }

        xhr.onload = function () {
            var result = null;

            try {
                result = JSON.parse(xhr.responseText);
            } catch (e) {}

            finish(null, result, xhr.status);
        };

        xhr.onerror = function () {
            finish(new Error("ارتباط با سرویس ورود برقرار نشد."), null, xhr.status);
        };

        xhr.ontimeout = function () {
            finish(new Error("مهلت اتصال به سرویس تمام شد."), null, xhr.status);
        };

        try {
            xhr.send(data || null);
        } catch (e) {
            finish(e, null, xhr.status);
        }
    }

    function setStatus(message) {
        if (statusElement) {
            statusElement.textContent = message;
        }
    }

    function clearTimers() {
        if (pollTimer) {
            clearInterval(pollTimer);
            pollTimer = null;
        }

        if (expiryTimer) {
            clearInterval(expiryTimer);
            expiryTimer = null;
        }
    }

    
function createScreen() {
    overlay = document.createElement("div");
    overlay.id = "digimoviez-login-screen";

    overlay.style.cssText =
    "position:fixed;inset:0;z-index:99999;" +
    "display:flex;align-items:center;justify-content:center;" +
    "box-sizing:border-box;padding:20px;" +
    "background:radial-gradient(circle at center,#25243b,#080910 75%);" +
    "direction:rtl;color:#fff;font-family:Vazirmatn,Arial,sans-serif;";

    var panel = document.createElement("div");

   panel.style.cssText =
    "width:480px;max-width:85vw;max-height:90vh;" +
    "padding:25px;box-sizing:border-box;" +
    "display:flex;flex-direction:column;align-items:center;justify-content:center;" +
    "overflow-y:auto;text-align:center;" +
    "border:1px solid rgba(255,255,255,.12);" +
    "border-radius:22px;background:rgba(20,21,36,.94);" +
    "box-shadow:0 20px 70px rgba(0,0,0,.45);";

    var title = document.createElement("h1");
    title.textContent = "DIGIMOVIEZ";
    title.style.cssText =
        "font-size:30px;margin:0 0 12px;color:#ffdf57;";

    var description = document.createElement("p");
    description.textContent = "برای ورود، QR Code را با گوشی اسکن کنید.";
    description.style.cssText =
        "font-size:17px;color:#e5dfc9;margin-bottom:25px;";

    qrContainer = document.createElement("div");
    qrContainer.style.cssText =
    "width:240px;height:240px;min-width:240px;min-height:240px;" +
    "box-sizing:border-box;flex-shrink:0;align-self:center;" +
    "margin:0 auto 22px;padding:10px;" +
    "background:#fff;border-radius:12px;" +
    "display:flex;align-items:center;justify-content:center;";

    timerElement = document.createElement("div");
    timerElement.style.cssText =
        "font-size:15px;color:#ffdf57;margin:12px 0;";

    statusElement = document.createElement("div");
    statusElement.style.cssText =
        "min-height:55px;font-size:15px;line-height:2;color:#ddd;";

    var refresh = document.createElement("button");
    refresh.textContent = "دریافت QR جدید";
    refresh.style.cssText =
    "margin-top:15px;padding:13px 28px;border:0;" +
    "border-radius:30px;background:linear-gradient(135deg,rgb(241 197 9),rgb(201,155,0));" +
    "color:rgb(255 255 255);font-size:16px;font-weight:bold;font-family:inherit;";

    refresh.onclick = createQr;

    panel.appendChild(title);
    panel.appendChild(description);
    panel.appendChild(qrContainer);
    panel.appendChild(timerElement);
    panel.appendChild(statusElement);
    panel.appendChild(refresh);

    overlay.appendChild(panel);
    document.body.appendChild(overlay);
}


    function renderQr(url) {
        while (qrContainer.firstChild) {
            qrContainer.removeChild(qrContainer.firstChild);
        }

        if (typeof QRCode === "undefined") {
            setStatus("کتابخانه QR بارگذاری نشده است.");
            return false;
        }

        try {
            new QRCode(qrContainer, {
                text: url,
                width: 220,
                height: 220,
                colorDark: "#000000",
                colorLight: "#ffffff",
                correctLevel: QRCode.CorrectLevel.H
            });

            return true;
        } catch (e) {
            setStatus("ساخت QR ناموفق بود.");
            return false;
        }
    }

    function updateTimer() {
        var minutes = Math.floor(remaining / 60);
        var seconds = remaining % 60;

        timerElement.textContent =
            "زمان باقی‌مانده: " +
            minutes + ":" + (seconds < 10 ? "0" : "") + seconds;
    }

    function startCountdown(seconds) {
        remaining = seconds;
        updateTimer();

        expiryTimer = setInterval(function () {
            remaining--;
            updateTimer();

            if (remaining <= 0) {
                clearTimers();
                activeSessionId = null;
                setStatus("QR منقضی شد؛ در حال دریافت QR جدید...");

                setTimeout(createQr, 1000);
            }
        }, 1000);
    }

    function createQr() {
        if (busy || completed) return;

        busy = true;
        clearTimers();
        activeSessionId = null;

        while (qrContainer.firstChild) {
            qrContainer.removeChild(qrContainer.firstChild);
        }

        timerElement.textContent = "";
        setStatus("در حال دریافت QR از سرور...");

        request(
            "POST",
            SESSION_BASE + "create",
            null,
            function (error, response, status) {
                busy = false;

                if (error || status < 200 || status >= 300) {
                    setStatus(error ? error.message : "ساخت QR ناموفق بود. HTTP " + status);
                    return;
                }

                if (!response || !response.success ||
                    !response.session_id || !response.qr_url) {
                    setStatus(
                        response && response.error
                            ? response.error
                            : "پاسخ سرور معتبر نیست."
                    );
                    return;
                }

                activeSessionId = response.session_id;

                if (!renderQr(response.qr_url)) {
                    activeSessionId = null;
                    return;
                }

                setStatus("QR را با گوشی اسکن کنید و ورود را تأیید کنید.");

                startCountdown(Number(response.expires_in) || 120);
                startPoll();
            }
        );
    }

    function startPoll() {
        if (!activeSessionId || completed) return;

        pollTimer = setInterval(function () {
            if (!activeSessionId || completed) return;

            request(
                "POST",
                SESSION_BASE + "poll",
                JSON.stringify({
                    session_id: activeSessionId
                }),
                function (error, response, status) {
                    if (error) {
                        console.log("[DigiMoviez Auth] Poll:", error.message);
                        return;
                    }

                    if (status === 404) {
                        clearTimers();
                        activeSessionId = null;
                        setStatus("نشست QR منقضی شد؛ در حال دریافت QR جدید...");
                        setTimeout(createQr, 1000);
                        return;
                    }

                    if (!response || !response.success) {
                        return;
                    }

                    if (response.status === "logged_in") {
                        onLoginSuccess();
                    }
                },
                {
                    "Content-Type": "application/json"
                }
            );
        }, 2000);
    }

    function onLoginSuccess() {
        if (completed || !activeSessionId) return;

        completed = true;
        clearTimers();

        var sessionId = activeSessionId;

        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify({
                session_id: sessionId,
                logged_at: new Date().getTime()
            }));
        } catch (e) {}

        setStatus("ورود موفق بود؛ در حال دریافت اطلاعات...");

        setTimeout(function () {
            if (overlay && overlay.parentNode) {
                overlay.parentNode.removeChild(overlay);
            }

            overlay = null;

            var app = document.getElementById("app");
            if (app) app.style.display = "";

            if (typeof loginCallback === "function") {
                loginCallback(sessionId);
            }
        }, 700);
    }

    function validateSession(sessionId, callback) {
        request(
            "GET",
            SESSION_BASE + "subscription",
            null,
            function (error, response, status) {
                callback(
                    !error &&
                    status >= 200 &&
                    status < 300 &&
                    response &&
                    response.success === true
                );
            },
            {
                "X-Session-ID": sessionId
            }
        );
    }

    function requireLogin(callback) {
        loginCallback = callback;
        completed = false;

        var saved = null;

        try {
            saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
        } catch (e) {}

        if (saved && saved.session_id) {
            var app = document.getElementById("app");
            if (app) app.style.display = "none";

            validateSession(saved.session_id, function (valid) {
                if (valid) {
                    if (app) app.style.display = "";
                    callback(saved.session_id);
                    return;
                }

                try {
                    localStorage.removeItem(STORAGE_KEY);
                } catch (e) {}

                showLogin();
            });

            return;
        }

        showLogin();
    }

    function showLogin() {
        var app = document.getElementById("app");
        if (app) app.style.display = "none";

        createScreen();
        createQr();

        document.addEventListener("keydown", handleLoginKey, true);
    }

    function handleLoginKey(event) {
        if (!overlay) {
            document.removeEventListener("keydown", handleLoginKey, true);
            return;
        }

        var key = event.keyCode || event.which;

        if (key === 13) {
            event.preventDefault();
            createQr();
        }
    }

    window.DigiMoviezAuth = {
        requireLogin: requireLogin
    };
}());
