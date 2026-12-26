
(function () {
    "use strict";

    var API_BASE = "http://138.124.53.174/digimoviez-api/";
    var SESSION_BASE = "http://138.124.53.174/digimoviez-session/";


    function getImageUrl(imageUrl) {
        if (!imageUrl) return "";

        var url = String(imageUrl).trim();

        if (!url) return "";

        if (url.indexOf("//") === 0) {
            url = "https:" + url;
        }

        if (!/^https?:\/\//i.test(url)) {
            return "";
        }

        var proxyPrefix = SESSION_BASE + "image?url=";

        if (url.indexOf(proxyPrefix) === 0) {
            return url;
        }

        return proxyPrefix + encodeURIComponent(url);
    }


    function request(body, callback, page) {
        var bodyData = {
            adv_s: "",
            adv_movie_type: "all",
            adv_director: "",
            adv_cast: "",
            adv_release_year: {
                min: null,
                max: null
            },
            adv_imdb_rate: {
                min: null,
                max: null
            },
            adv_country: "0",
            adv_age: "0",
            adv_genre: "0",
            adv_quality: "0",
            adv_network: "0",
            adv_order: "publish_date",
            adv_dubbed: "0",
            adv_censorship: "0",
            adv_subtitle: "0",
            adv_online: "0",
            per_page: 50,
            paged: Math.max(1, parseInt(page, 10) || 1)
        };

        if (body && body.search) {
            bodyData.adv_s = body.search;
        }

        console.log("[DigiMoviez Pagination] Request:", {
            requestedPage: bodyData.paged,
            perPage: bodyData.per_page,
            body: bodyData
        });

        var maxAttempts = 5;
        var attempt = 0;
        var completed = false;

        function finish(error, items) {
            if (completed) return;
            completed = true;
            callback(error, items);
        }

        function retryOrFinish(error, status) {
            error.status = status || 0;

            var retryable = !status ||
                status === 429 ||
                status >= 500;

            if (retryable && attempt < maxAttempts) {
                console.warn(
                    "[DigiMoviez Pagination] Retry:",
                    attempt,
                    "/",
                    maxAttempts,
                    error.message
                );

                setTimeout(sendRequest, 500);
                return;
            }

            finish(error);
        }

        function sendRequest() {
            if (completed) return;

            attempt++;

            var xhr = new XMLHttpRequest();

            xhr.open("POST", API_BASE + "adv_search_movies", true);
            xhr.withCredentials = true;
            xhr.timeout = 3000;
            xhr.setRequestHeader("Content-Type", "application/json");
            xhr.setRequestHeader("Accept", "application/json");

            xhr.onload = function () {
                if (xhr.status < 200 || xhr.status >= 300) {
                    retryOrFinish(
                        new Error("HTTP " + xhr.status),
                        xhr.status
                    );
                    return;
                }

                var response = null;

                try {
                    response = JSON.parse(xhr.responseText);
                } catch (e) { }

                if (!response || response.status !== true ||
                    !response.result || !response.result.items) {
                    finish(new Error("ساختار پاسخ API معتبر نیست."));
                    return;
                }

                console.log("[DigiMoviez Pagination] Response:", {
                    requestedPage: bodyData.paged,
                    count: response.result.items.length,
                    firstIds: response.result.items.slice(0, 5).map(function (item) {
                        return item.id;
                    }),
                    resultKeys: Object.keys(response.result),
                    attempts: attempt
                });

                finish(null, response.result.items);
            };

            xhr.onerror = function () {
                retryOrFinish(
                    new Error("ارتباط با API برقرار نشد.")
                );
            };

            xhr.ontimeout = function () {
                retryOrFinish(
                    new Error("مهلت دریافت اطلاعات تمام شد.")
                );
            };

            xhr.send(JSON.stringify(bodyData));
        }

        sendRequest();
    }

    function getMovieDetail(sessionId, movieId, callback) {
        var url = SESSION_BASE + "movie?post_id=" +
            encodeURIComponent(movieId);

        var maxAttempts = 5;
        var attempt = 0;
        var completed = false;

        function finish(error, detail) {
            if (completed) return;
            completed = true;
            callback(error, detail);
        }

        function retryOrFinish(error, status) {
            error.status = status || 0;

            var retryable = !status ||
                status === 429 ||
                status >= 500;

            if (retryable && attempt < maxAttempts) {
                console.warn(
                    "[DigiMoviez Movie Detail] Retry:",
                    attempt,
                    "/",
                    maxAttempts,
                    error.message
                );

                setTimeout(sendRequest, 500);
                return;
            }

            finish(error);
        }

        function sendRequest() {
            if (completed) return;

            attempt++;

            var xhr = new XMLHttpRequest();

            xhr.open("GET", url, true);
            xhr.withCredentials = true;
            xhr.timeout = 7000;

            xhr.setRequestHeader("X-Session-ID", sessionId);
            xhr.setRequestHeader("Accept", "application/json");

            xhr.onload = function () {
                var response = null;

                try {
                    response = JSON.parse(xhr.responseText);
                } catch (e) { }

                if (xhr.status < 200 || xhr.status >= 300) {
                    retryOrFinish(
                        new Error(
                            response && response.error
                                ? response.error
                                : "HTTP " + xhr.status
                        ),
                        xhr.status
                    );
                    return;
                }

                if (!response || response.success !== true ||
                    !response.detail || response.detail.status !== true) {
                    finish(new Error(
                        response && response.error
                            ? response.error
                            : "اطلاعات فیلم معتبر نیست."
                    ));
                    return;
                }

                response.detail.qualities = response.qualities || [];
response.detail.play_qualities = response.play_qualities || [];

                console.log("[DigiMoviez Movie Detail] Success:", {
                    movieId: movieId,
                    attempts: attempt
                });

                finish(null, response.detail);
            };

            xhr.onerror = function () {
                retryOrFinish(
                    new Error("ارتباط با سرویس جزئیات فیلم برقرار نشد.")
                );
            };

            xhr.ontimeout = function () {
                retryOrFinish(
                    new Error("مهلت دریافت جزئیات فیلم تمام شد.")
                );
            };

            xhr.send();
        }

        sendRequest();
    }

    function getTrailerStreamUrl(sessionId, movieId, callback) {
        var xhr = new XMLHttpRequest();

        xhr.open("POST", SESSION_BASE + "trailer", true);
        xhr.withCredentials = true;
        xhr.timeout = 35000;

        xhr.setRequestHeader("Content-Type", "application/json");
        xhr.setRequestHeader("Accept", "application/json");
        xhr.setRequestHeader("X-Session-ID", sessionId);

        xhr.onload = function () {
            var response = null;

            try {
                response = JSON.parse(xhr.responseText);
            } catch (e) { }

            if (xhr.status < 200 || xhr.status >= 300 ||
                !response || response.success !== true ||
                !response.stream_path) {
                callback(new Error(
                    response && response.error
                        ? response.error
                        : "ساخت لینک پخش تریلر ناموفق بود."
                ));
                return;
            }

            callback(null, SESSION_BASE.replace(/\/$/, "") +
                response.stream_path.replace(/^\/digimoviez-session/, ""));
        };

        xhr.onerror = function () {
            callback(new Error("ارتباط با سرویس تریلر برقرار نشد."));
        };

        xhr.ontimeout = function () {
            callback(new Error("مهلت دریافت تریلر تمام شد."));
        };

        xhr.send(JSON.stringify({
            post_id: movieId
        }));
    }

    function getSubscriptionStatus(sessionId, callback) {
        var xhr = new XMLHttpRequest();

        xhr.open("GET", SESSION_BASE + "subscription", true);
        xhr.withCredentials = true;
        xhr.timeout = 10000;
        xhr.setRequestHeader("X-Session-ID", sessionId);

        xhr.onload = function () {
            var response = null;

            try {
                response = JSON.parse(xhr.responseText);
            } catch (e) { }

            if (xhr.status < 200 || xhr.status >= 300) {
                var requestError = new Error(
                    response && response.error
                        ? response.error
                        : "HTTP " + xhr.status
                );

                requestError.status = xhr.status;
                callback(requestError);
                return;
            }

            if (!response || response.success !== true) {
                callback(new Error("پاسخ وضعیت اشتراک معتبر نیست."));
                return;
            }

            callback(null, response);
        };

        xhr.onerror = function () {
            callback(new Error("ارتباط با سرویس اشتراک برقرار نشد."));
        };

        xhr.ontimeout = function () {
            callback(new Error("مهلت بررسی اشتراک تمام شد."));
        };

        xhr.send();
    }

    function getType(item) {
        var type = String(
            item.type || item.movie_type || item.post_type || ""
        ).toLowerCase();

        if (type.indexOf("serie") !== -1 ||
            type.indexOf("series") !== -1 ||
            type.indexOf("tv") !== -1) {
            return "serie";
        }

        return "movie";
    }

    function getGenre(item) {
        var genre = item.genre || item.genres || [];

        if (Object.prototype.toString.call(genre) === "[object Array]") {
            return genre.join(" ");
        }

        return String(genre || "");
    }

    function isAnime(item) {
        var text = getGenre(item) + " " +
            String(item.title || "") + " " +
            String(item.title_en || "");

        text = text.toLowerCase();

        return text.indexOf("انیمیشن") !== -1 ||
            text.indexOf("انیمه") !== -1 ||
            text.indexOf("animation") !== -1 ||
            text.indexOf("anime") !== -1;
    }

    function getRating(item) {
        return parseFloat(item.imdb_rate || item.imdb || 0) || 0;
    }

    function getHomePage(page, callback) {
        request(null, function (error, items) {
            if (error) {
                callback(error);
                return;
            }

            var movies = [];
            var series = [];
            var anime = [];

            for (var i = 0; i < items.length; i++) {
                var item = items[i];

                if (getType(item) === "serie") {
                    series.push(item);
                } else {
                    movies.push(item);

                    if (isAnime(item)) {
                        anime.push(item);
                    }
                }
            }

            var top = movies.slice(0);

            top.sort(function (a, b) {
                return getRating(b) - getRating(a);
            });

            callback(null, {
                movies: movies,
                series: series,
                top: top,
                anime: anime
            }, items.length);
        }, page);
    }

    function getHome(callback) {
        getHomePage(1, function (error, lists, itemCount) {
            if (error) {
                callback(error);
                return;
            }

            lists.top = lists.top.slice(0, 50);

            callback(null, lists, itemCount);
        });
    }

    function search(query, callback) {
        request({ search: query }, function (error, items) {
            if (error) {
                callback(error);
                return;
            }

            callback(null, items);
        });
    }

    window.DigiMoviezAPI = {
        getHome: getHome,
        getHomePage: getHomePage,
        search: search,
        getSubscriptionStatus: getSubscriptionStatus,
        getMovieDetail: getMovieDetail,
        getTrailerStreamUrl: getTrailerStreamUrl,
        getImageUrl: getImageUrl
    };
}());
