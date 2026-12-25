
(function () {
    "use strict";

    var PROXY_BASE = "http://138.124.53.174";
    var QR_PAGE_URL = PROXY_BASE + "/digimoviez-qr-page/";
    var QR_AJAX_URL = PROXY_BASE + "/digimoviez-qr/";
    var STORAGE_KEY = "digimoviez_tv_qr_login_v1";

    var overlay = null;
    var qrContainer = null;
    var statusElement = null;
    var timerElement = null;
    var activeToken = null;
    var activeNonce = null;
    var pollTimer = null;
    var expiryTimer = null;
    var remaining = 120;
    var busy = false;
    var completed = false;

    function request(method, url, data, callback, textResponse) {
        var xhr = new XMLHttpRequest();
        var finished = false;

        function finish(error, result, status) {
            if (finished) return;
            finished = true;
            callback(error, result, status, xhr);
        }

        xhr.open(method, url, true);
        xhr.withCredentials = true;
        xhr.timeout = 20000;

        if (method === "POST") {
            xhr.setRequestHeader(
                "Content-Type",
                "application/x-www-form-urlencoded; charset=UTF-8"
            );
        }

        xhr.onload = function () {
            var result = xhr.responseText;

            if (!textResponse) {
                try {
                    result = JSON.parse(result);
                } catch (e) {
                    result = null;
                }
            }

            finish(null, result, xhr.status);
        };

        xhr.onerror = function () {
            finish(new Error("ارتباط با سرور برقرار نشد."), null, xhr.status);
        };

        xhr.ontimeout = function () {
            finish(new Error("مهلت اتصال به سرور تمام شد."), null, xhr.status);
        };

        try {
            xhr.send(data || null);
        } catch (e) {
            finish(e, null, xhr.status);
        }
    }

    function encodeForm(data) {
        var parts = [];

        for (var key in data) {
            if (data.hasOwnProperty(key)) {
                parts.push(
                    encodeURIComponent(key) + "=" +
                    encodeURIComponent(data[key])
                );
            }
        }

        return parts.join("&");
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
            "position:fixed;inset:0;z-index:9999;" +
            "display:flex;align-items:center;justify-content:center;" +
            "background:radial-gradient(circle at center,#25243b,#080910 75%);" +
            "direction:rtl;color:#fff;font-family:Vazirmatn,Arial,sans-serif;";

        var panel = document.createElement("div");

        panel.style.cssText =
            "width:480px;padding:35px;text-align:center;" +
            "border:1px solid rgba(255,255,255,.12);" +
            "border-radius:22px;background:rgba(20,21,36,.94);" +
            "box-shadow:0 20px 70px rgba(0,0,0,.45);";

        var title = document.createElement("h1");
        title.textContent = "DIGIMOVIEZ";
        title.style.cssText = "font-size:30px;margin:0 0 12px;";

        var description = document.createElement("p");
        description.textContent =
            "برای ورود، QR Code را با گوشی اسکن کنید.";
        description.style.cssText =
            "font-size:17px;color:#c5c4d2;margin-bottom:25px;";

        qrContainer = document.createElement("div");
        qrContainer.style.cssText =
            "width:240px;height:240px;margin:0 auto 22px;" +
            "padding:10px;background:#fff;border-radius:12px;" +
            "display:flex;align-items:center;justify-content:center;";

        timerElement = document.createElement("div");
        timerElement.style.cssText =
            "font-size:15px;color:#b6a5ff;margin:12px 0;";

        statusElement = document.createElement("div");
        statusElement.style.cssText =
            "min-height:55px;font-size:15px;line-height:2;color:#ddd;";

        var refresh = document.createElement("button");
        refresh.textContent = "دریافت QR جدید";
        refresh.style.cssText =
            "margin-top:15px;padding:13px 28px;border:0;" +
            "border-radius:30px;background:#7054eb;color:#fff;" +
            "font-size:16px;font-family:inherit;";

        refresh.onclick = function () {
            createQr();
        };

        panel.appendChild(title);
        panel.appendChild(description);
        panel.appendChild(qrContainer);
        panel.appendChild(timerElement);
        panel.appendChild(statusElement);
        panel.appendChild(refresh);

        overlay.appendChild(panel);
        document.body.appendChild(overlay);
    }

    function extractNonce(html) {
        var patterns = [
            /var\s+nonce\s*=\s*['"]([^'"]+)['"]/i,
            /security\s*:\s*['"]([^'"]+)['"]/i
        ];

        for (var i = 0; i < patterns.length; i++) {
            var match = html.match(patterns[i]);

            if (match && match[1]) {
                return match[1];
            }
        }

        return null;
    }

    function loadNonce(callback) {
        request("GET", QR_PAGE_URL, null, function (error, html, status) {
            if (error) {
                callback(error);
                return;
            }

            if (status < 200 || status >= 300 || typeof html !== "string") {
                callback(new Error("صفحه ورود دریافت نشد."));
                return;
            }

            var nonce = extractNonce(html);

            if (!nonce) {
                callback(new Error("Nonce صفحه ورود پیدا نشد."));
                return;
            }

            callback(null, nonce);
        }, true);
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
                activeToken = null;
                setStatus("QR منقضی شد؛ در حال ساخت QR جدید...");
                setTimeout(createQr, 1000);
            }
        }, 1000);
    }

    function createQr() {
        if (busy || completed) return;

        busy = true;
        clearTimers();
        activeToken = null;
        activeNonce = null;

        while (qrContainer.firstChild) {
            qrContainer.removeChild(qrContainer.firstChild);
        }

        timerElement.textContent = "";
        setStatus("در حال دریافت اطلاعات ورود...");

        loadNonce(function (error, nonce) {
            if (error) {
                busy = false;
                setStatus(error.message);
                return;
            }

            activeNonce = nonce;
            setStatus("در حال ساخت QR Code...");

            request(
                "POST",
                QR_AJAX_URL,
                encodeForm({
                    action: "digi_qr_login_create",
                    security: activeNonce
                }),
                function (requestError, response, status) {
                    busy = false;

                    if (requestError || status < 200 || status >= 300) {
                        setStatus(
                            requestError ? requestError.message :
                            "ساخت QR ناموفق بود. HTTP " + status
                        );
                        return;
                    }

                    if (!response || !response.success ||
                        !response.data || !response.data.token ||
                        !response.data.url) {
                        setStatus("سرور نتوانست QR ایجاد کند.");
                        return;
                    }

                    activeToken = response.data.token;

                    if (!renderQr(response.data.url)) {
                        activeToken = null;
                        return;
                    }

                    setStatus("QR را با گوشی اسکن کنید و وارد حساب شوید.");

                    startCountdown(
                        Number(response.data.expires_in) || 120
                    );

                    startPoll();
                }
            );
        });
    }

    function startPoll() {
        if (!activeToken || !activeNonce) return;

        pollTimer = setInterval(function () {
            if (!activeToken || completed) return;

            request(
                "POST",
                QR_AJAX_URL,
                encodeForm({
                    action: "digi_qr_login_poll",
                    security: activeNonce,
                    token: activeToken
                }),
                function (error, response, status) {
                    if (error) return;

                    if (status === 404) {
                        clearTimers();
                        activeToken = null;
                        setStatus("QR منقضی شد.");
                        setTimeout(createQr, 1000);
                        return;
                    }

                    if (!response || !response.success ||
                        !response.data) return;

                    if (response.data.status === "logged_in") {
                        onLoginSuccess();
                    }
                }
            );
        }, 2000);
    }

    function onLoginSuccess() {
        if (completed) return;

        completed = true;
        clearTimers();
        activeToken = null;
        activeNonce = null;

        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify({
                logged_in: true,
                logged_at: new Date().getTime()
            }));
        } catch (e) {}

        setStatus("ورود موفق بود؛ در حال دریافت فیلم‌ها...");

        setTimeout(function () {
            if (overlay && overlay.parentNode) {
                overlay.parentNode.removeChild(overlay);
            }

            overlay = null;

            var app = document.getElementById("app");
            if (app) app.style.display = "";

            if (typeof window.digimoviezLoginComplete === "function") {
                window.digimoviezLoginComplete();
            }
        }, 700);
    }

    function requireLogin(callback) {
        var saved = null;

        try {
            saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
        } catch (e) {}

        if (saved && saved.logged_in) {
            callback();
            return;
        }

        var app = document.getElementById("app");
        if (app) app.style.display = "none";

        createScreen();
        createQr();

        window.digimoviezLoginComplete = callback;

        document.addEventListener("keydown", function (event) {
            if (!overlay) return;

            var key = event.keyCode || event.which;

            if (key === 13) {
                event.preventDefault();
                createQr();
            }
        }, true);
    }

    window.DigiMoviezAuth = {
        requireLogin: requireLogin
    };
}());
