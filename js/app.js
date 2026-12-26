var dataWorker = null;
var workerJobs = {};
var workerJobId = 0;

(function () {
    "use strict";

    var ROWS = [
        {
            key: "recent",
            type: "movie",
            listId: "recent-list",
            sectionId: "recent-section",
        },
        {
            key: "movies",
            type: "movie",
            listId: "movies-list",
            sectionId: "movies-section",
        },
        {
            key: "series",
            type: "serie",
            listId: "series-list",
            sectionId: "series-section",
        },
        { key: "top", type: "movie", listId: "top-list", sectionId: "top-section" },
        {
            key: "anime",
            type: "movie",
            listId: "anime-list",
            sectionId: "anime-section",
        },
    ];
    var playerPaused = false;
    var playerSourceUrl = "";
    var playerEngine = "";
    var hlsPlayer = null;
    var playerPausedPosition = 0;
    var playerSavedDuration = 0;
    var playerControlsFocus = false;
    var playerControlIndex = 0;
    var status = document.getElementById("status");
    var details = document.getElementById("details");
    var returnToSearch = false;
    var returnToMore = false;

    var moreScreen = document.getElementById("more-screen");
    var moreResultsContainer = document.getElementById("more-results");
    var moreTitle = document.getElementById("more-title");
    var moreStatus = document.getElementById("more-status");

    var moreOpen = false;
    var moreRowIndex = -1;
    var moreItems = [];
    var moreRendered = 0;
    var morePage = 1;
    var moreHasMore = false;
    var moreLoading = false;
    var moreRequestId = 0;
    var selectedMoreIndex = 0;
    var playerCaptions = [];
    var playerSubtitleData = [];
    var selectedSubtitleIndex = -1;
    var avplaySubtitleHideTimer = null;
    var subtitleMenuOpen = false;
    var playerAudioTracks = [];
    var selectedAudioTrackIndex = -1;
    var subtitleMenuSection = "subtitles";
    var subtitleOverlayTimer = null;
    var subtitleRequestId = 0;
    var homeReturnSelected = 0;
    var homeReturnScrollTop = 0;
    var homePageItemCount = 0;
    var detailTitle = document.getElementById("detail-title");
    var detailDescription = document.getElementById("detail-description");
    var detailPoster = document.getElementById("detail-poster");
    var detailBackdrop = document.getElementById("detail-backdrop");
    var detailYear = document.getElementById("detail-year");
    var detailGenre = document.getElementById("detail-genre");
    var detailRating = document.getElementById("detail-rating");
    var detailLabel = document.getElementById("detail-label");
    var seriesSelector = document.getElementById("series-selector");
    var seasonList = document.getElementById("season-list");
    var episodeList = document.getElementById("episode-list");
    var searchOpenButton = document.getElementById("search-open");
    var searchScreen = document.getElementById("search-screen");
    var searchForm = document.getElementById("search-form");
    var searchInput = document.getElementById("search-input");
    var searchStatus = document.getElementById("search-status");
    var searchResultsContainer = document.getElementById("search-results");
    var seekHoldTimer = null;
    var seekHoldDirection = 0;
    var seekTargetTime = 0;
    var searchOpen = false;
    var searchResults = [];
    var selectedSearchIndex = 0;
    var searchFocusArea = "input";
    var heroActionSelected = 0;
    var movieQualitySelector = document.getElementById("movie-quality-selector");
    var movieQualityList = document.getElementById("movie-quality-list");
    var movieSources = [];
    var selectedMovieQualityIndex = 0;
    var continueButton = document.getElementById("continue-button");
    var recentStorageKey = "bisnor-tv-recently-played";
    var currentPlaybackMedia = null;
    var lastProgressSavedTime = 0;
    var digiMoviezSessionId = "";
    var seriesSeasons = [];
    var selectedSeasonIndex = 0;
    var selectedQualityIndex = 0;
    var qualityList = document.getElementById("quality-list");
    var hero = document.getElementById("hero");
    var heroContent = document.getElementById("hero-content");
    var heroTitle = document.getElementById("hero-title");
    var heroDescription = document.getElementById("hero-description");
    var heroMeta = document.getElementById("hero-meta");
    var heroOpen = document.getElementById("hero-open");
    var backButton = document.getElementById("back-button");
    var detailScrollTimer = null;
    var playerHlsLevel = -1;
    var playerHlsResolution = "";
    var dataByRow = {
        recent: [],
        movies: [],
        series: [],
        top: [],
        anime: [],
    };
    var lastFocusedCard = null;
    var selectedRow = 0;
    var selected = 0;
    var heroSelected = false;
    var detailOpen = false;
    var recentDeleteFocused = false;
    var activeMedia = null;
    var playerOpen = false;
    var detailButtonSelected = 0;
    var seekHoldDuration = 0;
    var detailFocusArea = "buttons";
    var selectedEpisodeIndex = 0;
    var playerPlaying = false;
    var heroMedia = null;
    continueButton.disabled = true;
    continueButton.style.opacity = "0.5";
    function updateDetailsSelection() {
        var hasContinue = continueButton.style.display !== "none";

        continueButton.classList.toggle(
            "active",
            detailFocusArea === "buttons" && hasContinue && detailButtonSelected === 0
        );

        backButton.classList.toggle(
            "active",
            detailFocusArea === "buttons" &&
            (!hasContinue || detailButtonSelected === 1)
        );

        var detailInfo = document.querySelector(".detail-info");
        if (!detailInfo) return;

        if (detailScrollTimer) {
            clearTimeout(detailScrollTimer);
        }

        detailScrollTimer = setTimeout(function () {
            if (!detailOpen) return;

            var focusedItem = null;

            if (detailFocusArea === "buttons") {
                focusedItem = hasContinue && detailButtonSelected === 0
                    ? continueButton
                    : backButton;
            } else if (detailFocusArea === "seasons") {
                focusedItem = seasonList.querySelector(".selector-item.focused");
            } else if (detailFocusArea === "qualities") {
                focusedItem = qualityList.querySelector(".selector-item.focused");
            } else if (detailFocusArea === "episodes") {
                focusedItem = episodeList.querySelector(".selector-item.focused");
            } else if (detailFocusArea === "movie-qualities") {
                focusedItem = movieQualityList.querySelector(".selector-item.focused");
            }

            if (!focusedItem) return;

            var containerRect = detailInfo.getBoundingClientRect();
            var itemRect = focusedItem.getBoundingClientRect();

            var visibleTop = containerRect.top + detailInfo.clientTop + 18;
            var visibleBottom = containerRect.top + detailInfo.clientTop +
                detailInfo.clientHeight - 18;

            if (itemRect.top < visibleTop) {
                detailInfo.scrollTop -= visibleTop - itemRect.top;
            } else if (itemRect.bottom > visibleBottom) {
                detailInfo.scrollTop += itemRect.bottom - visibleBottom;
            }
        }, 0);
    }

    function moveEpisodeSelection(direction) {
        var items = episodeList.querySelectorAll(".selector-item");
        var currentItem = items[selectedEpisodeIndex];

        if (!currentItem) return false;

        var currentRect = currentItem.getBoundingClientRect();
        var currentX = currentRect.left + currentRect.width / 2;
        var currentY = currentRect.top + currentRect.height / 2;

        var bestIndex = -1;
        var bestScore = Infinity;

        for (var i = 0; i < items.length; i++) {
            if (i === selectedEpisodeIndex) continue;

            var rect = items[i].getBoundingClientRect();
            var x = rect.left + rect.width / 2;
            var y = rect.top + rect.height / 2;

            var dx = x - currentX;
            var dy = y - currentY;
            var primary;
            var secondary;

            if (direction === "up") {
                if (dy >= -5) continue;
                primary = Math.abs(dy);
                secondary = Math.abs(dx);
            } else if (direction === "down") {
                if (dy <= 5) continue;
                primary = Math.abs(dy);
                secondary = Math.abs(dx);
            } else {
                continue;
            }

            var score = primary + secondary * 2;

            if (score < bestScore) {
                bestScore = score;
                bestIndex = i;
            }
        }

        if (bestIndex === -1) return false;

        selectedEpisodeIndex = bestIndex;
        updateSeriesFocus();

        return true;
    }
    function moveSelectorGridSelection(list, selectedIndex, direction) {
        var items = list.querySelectorAll(".selector-item");
        var currentItem = items[selectedIndex];

        if (!currentItem) return false;

        var currentRect = currentItem.getBoundingClientRect();
        var currentX = currentRect.left + currentRect.width / 2;
        var currentY = currentRect.top + currentRect.height / 2;

        var bestIndex = -1;
        var bestScore = Infinity;

        for (var i = 0; i < items.length; i++) {
            if (i === selectedIndex) continue;

            var rect = items[i].getBoundingClientRect();
            var x = rect.left + rect.width / 2;
            var y = rect.top + rect.height / 2;

            var dx = x - currentX;
            var dy = y - currentY;

            if (direction === "up" && dy >= -5) continue;
            if (direction === "down" && dy <= 5) continue;

            var primary = Math.abs(dy);
            var secondary = Math.abs(dx);
            var score = primary + secondary * 2;

            if (score < bestScore) {
                bestScore = score;
                bestIndex = i;
            }
        }

        return bestIndex;
    }
    function firstValue(obj, keys, fallback) {
        if (!obj || typeof obj !== "object") return fallback;

        for (var i = 0; i < keys.length; i++) {
            var value = obj[keys[i]];

            if (value !== undefined && value !== null && value !== "") {
                return value;
            }
        }

        return fallback;
    }

    function valueText(value) {
        if (value === undefined || value === null) return "";

        if (Object.prototype.toString.call(value) === "[object Array]") {
            var parts = [];

            for (var i = 0; i < value.length; i++) {
                var item = value[i];

                if (item && typeof item === "object") {
                    item = firstValue(item, ["name", "title", "label"], "");
                }

                if (item !== "") parts.push(String(item));
            }

            return parts.join("، ");
        }

        if (typeof value === "object") {
            return String(firstValue(value, ["name", "title", "label"], ""));
        }

        return String(value);
    }


    function getImage(value) {
        var result = valueText(value);

        if (!result) return "";

        if (result.indexOf("//") === 0) {
            result = "https:" + result;
        }

        if (
            window.DigiMoviezAPI &&
            typeof window.DigiMoviezAPI.getImageUrl === "function"
        ) {
            return window.DigiMoviezAPI.getImageUrl(result);
        }

        return "";
    }

    function extractArray(data) {
        if (Object.prototype.toString.call(data) === "[object Array]") {
            return data;
        }

        if (!data || typeof data !== "object") {
            return [];
        }

        var keys = ["data", "results", "items", "movies", "series"];

        for (var i = 0; i < keys.length; i++) {
            if (data[keys[i]] !== undefined) {
                var found = extractArray(data[keys[i]]);

                if (found.length) return found;
            }
        }

        return [];
    }

    function normalizeListAsync(raw, type, done) {
        if (dataWorker) {
            var id = ++workerJobId;

            workerJobs[id] = {
                done: function (error, result) {
                    if (error) {
                        console.log(
                            "[Bisnor TV] Worker processing error: " + error.message,
                        );
                        done([]);
                    } else {
                        done(result);
                    }
                },
            };

            try {
                dataWorker.postMessage({
                    id: id,
                    type: type,
                    raw: typeof raw === "string" ? raw : JSON.stringify(raw || []),
                });
            } catch (e) {
                delete workerJobs[id];
                console.log("[Bisnor TV] Worker send error: " + e.message);
                normalizeListFallback(raw, type, done);
            }

            return;
        }

        normalizeListFallback(raw, type, done);
    }

    function cleanDisplayTitle(title) {
        return String(title || "")
            .replace(/^\s*دانلود\s+(?:(?:فیلم|سریال|انیمیشن)\s*)?/i, "")
            .replace(/^\s*[:：\-–—]+\s*/, "")
            .trim();
    }

    function cleanMedia(raw, type) {
        if (!raw || typeof raw !== "object") return null;

        var title = cleanDisplayTitle(valueText(firstValue(
            raw,
            ["title", "title_en", "name", "fa_title"],
            ""
        )));

        if (!title) return null;

        var score = parseFloat(valueText(firstValue(
            raw,
            ["imdb_rate", "imdb", "imdb_rating", "rating"],
            0
        ))) || 0;

        var rawType = String(firstValue(
            raw,
            ["type", "movie_type", "post_type"],
            type || "movie"
        )).toLowerCase();

        var mediaId = firstValue(
            raw,
            ["post_id", "id", "movie_id", "serie_id"],
            title
        );
        return {
            id: mediaId,

            type: (
                rawType.indexOf("serie") !== -1 ||
                rawType.indexOf("series") !== -1 ||
                rawType.indexOf("tv") !== -1
            ) ? "serie" : "movie",

            title: title,

            description: valueText(firstValue(
                raw,
                ["short_description", "description", "summary", "story"],
                ""
            )),

            year: valueText(firstValue(
                raw,
                ["release_year", "year", "publish_year"],
                ""
            )),

            genre: valueText(firstValue(
                raw,
                ["genre", "genres", "category", "categories"],
                ""
            )),

            imdb: score,

            image: getImage(firstValue(
                raw,
                ["image_url", "image", "poster", "poster_url", "thumbnail"],
                ""
            )),

            cover: getImage(firstValue(
                raw,
                ["featured_image_url", "cover", "cover_url"],
                ""
            )),

            backdrop: getImage(firstValue(
                raw,
                ["image_back", "backdrop", "backdrop_url", "background"],
                ""
            )),

            sources: []
        };
    }

    function normalizeListFallback(raw, type, done) {
        var source;

        try {
            source = extractArray(
                typeof raw === "string" ? JSON.parse(raw || "[]") : raw,
            );
        } catch (e) {
            done([]);
            return;
        }

        var result = [];
        var index = 0;

        function processBatch() {
            var end = Math.min(index + 10, source.length);

            while (index < end) {
                var media = cleanMedia(source[index], type);
                if (media) result.push(media);
                index++;
            }

            if (index < source.length) {
                setTimeout(processBatch, 16);
            } else {
                done(result);
            }
        }

        processBatch();
    }

    function currentList() {
        return dataByRow[ROWS[selectedRow].key] || [];
    }

    function currentMedia() {
        var list = currentList();
        return list[selected] || null;
    }



    function continueWatching() {
        if (!activeMedia || continueButton.disabled) return;

        var latestItems = loadRecentMedia();
        var mediaId = String(activeMedia.id || activeMedia.title);
        var mediaType = activeMedia.type === "serie" ? "serie" : "movie";

        for (var i = 0; i < latestItems.length; i++) {
            var item = latestItems[i];

            if (
                String(item.id || item.title) === mediaId &&
                item.type === mediaType
            ) {
                activeMedia.position = item.position || 0;
                activeMedia.duration = item.duration || 0;
                activeMedia.lastSeasonTitle = item.lastSeasonTitle || "";
                activeMedia.lastQualityTitle = item.lastQualityTitle || "";
                activeMedia.lastEpisodeTitle = item.lastEpisodeTitle || "";
                activeMedia.lastEpisodeIndex = item.lastEpisodeIndex || 0;
                break;
            }
        }

        var position = activeMedia.position || 0;
        var duration = activeMedia.duration || 0;

        if (duration > 0 && position >= duration - 10000) {
            position = 0;
        }

        if (activeMedia.type === "serie") {
            var seasonIndex = 0;

            for (var s = 0; s < seriesSeasons.length; s++) {
                if (seriesSeasons[s].title === activeMedia.lastSeasonTitle) {
                    seasonIndex = s;
                    break;
                }
            }

            var season = seriesSeasons[seasonIndex];

            if (!season || !season.qualities.length) {
                alert("فصل ذخیره‌شده پیدا نشد.");
                return;
            }

            var qualityIndex = 0;

            for (var q = 0; q < season.qualities.length; q++) {
                if (season.qualities[q].title === activeMedia.lastQualityTitle) {
                    qualityIndex = q;
                    break;
                }
            }

            var quality = season.qualities[qualityIndex];
            var episodeIndex = Math.max(
                0,
                Number(activeMedia.lastEpisodeIndex) || 0
            );

            if (activeMedia.lastEpisodeTitle) {
                for (var e = 0; e < quality.episodes.length; e++) {
                    if (quality.episodes[e].title === activeMedia.lastEpisodeTitle) {
                        episodeIndex = e;
                        break;
                    }
                }
            }

            if (!quality.episodes[episodeIndex]) {
                alert("قسمت ذخیره‌شده پیدا نشد.");
                return;
            }

            playSeriesEpisode(
                seasonIndex,
                qualityIndex,
                episodeIndex,
                position
            );

            return;
        }

        var source = movieSources[selectedMovieQualityIndex];

        if (!source || !source.url) {
            alert("کیفیت ذخیره‌شده در دسترس نیست.");
            return;
        }

        playMedia(activeMedia, false, source, position);
    }



    function showBanner(media, animate) {
        if (!media) return;

        activeMedia = media;
        heroMedia = media;
        updateDetailsSelection();
        function update() {
            heroTitle.textContent = media.title;

            heroDescription.textContent =
                media.description ||
                "برای مشاهده جزئیات این عنوان، دکمه OK را فشار دهید.";

            heroMeta.textContent =
                (media.year ? media.year + "  ·  " : "") +
                (media.imdb > 0
                    ? "IMDb " + media.imdb.toFixed(1)
                    : media.type === "serie"
                        ? "سریال"
                        : "فیلم");

            var image = getImage(media.backdrop || media.cover || media.image);

            var heroBackground = image
                ? "url('" + image.replace(/'/g, "%27") + "')"
                : "linear-gradient(110deg,#29364e,#111827)";

            hero.style.backgroundImage = heroBackground;
            hero.style.setProperty("--hero-image", heroBackground);

            heroContent.classList.remove("fade-out");
        }

        if (animate) {
            heroContent.classList.add("fade-out");

            setTimeout(function () {
                update();
            }, 450);
        } else {
            update();
        }
    }


    function loadRecentMedia() {
        try {
            var raw = localStorage.getItem(recentStorageKey);
            var items = raw ? JSON.parse(raw) : [];

            if (Object.prototype.toString.call(items) !== "[object Array]") {
                return [];
            }

            var changed = false;

            for (var i = 0; i < items.length; i++) {
                var item = items[i];

                if (!item || typeof item !== "object") continue;

                var image = getImage(item.image);
                var cover = getImage(item.cover);
                var backdrop = getImage(item.backdrop);

                if (item.image !== image) {
                    item.image = image;
                    changed = true;
                }

                if (item.cover !== cover) {
                    item.cover = cover;
                    changed = true;
                }

                if (item.backdrop !== backdrop) {
                    item.backdrop = backdrop;
                    changed = true;
                }
            }

            if (changed) {
                saveRecentMedia(items);
            }

            return items.slice(0, 10);
        } catch (e) {
            console.log("[Bisnor TV] Recent history error: " + e.message);
            return [];
        }
    }


    function saveRecentMedia(items) {
        try {
            localStorage.setItem(
                recentStorageKey,
                JSON.stringify(items.slice(0, 10))
            );
        } catch (e) {
            console.log("[Bisnor TV] Save history error: " + e.message);
        }
    }

    function deleteRecentMedia(index) {
        var items = loadRecentMedia();

        if (index < 0 || index >= items.length) return;

        items.splice(index, 1);

        saveRecentMedia(items);
        dataByRow.recent = items;
        recentDeleteFocused = false;

        if (selected >= items.length) {
            selected = Math.max(0, items.length - 1);
        }

        if (!items.length) {
            selectedRow = 1;
            selected = 0;

            renderRow(0, function () {
                if (dataByRow.movies.length) {
                    selectNearestInRow(1);
                } else {
                    updateSelection();
                }

                updateStatus();
            });

            return;
        }

        renderRow(0, function () {
            updateSelection();
            updateStatus();
        });
    }

    function rememberRecentMedia(media) {
        if (!media || !media.title) return;

        var items = loadRecentMedia();
        var type = media.type === "serie" ? "serie" : "movie";
        var id = String(media.id || media.title);
        var previous = null;

        for (var i = 0; i < items.length; i++) {
            if (
                String(items[i].id || items[i].title) === id &&
                items[i].type === type
            ) {
                previous = items[i];
                break;
            }
        }

        items = items.filter(function (item) {
            return !(
                String(item.id || item.title) === id &&
                item.type === type
            );
        });

        var entry = {
            id: media.id || media.title,
            type: type,
            title: media.title || (previous && previous.title) || "",
            description: media.description || (previous && previous.description) || "",
            year: media.year || (previous && previous.year) || "",
            genre: media.genre || (previous && previous.genre) || "",
            imdb: media.imdb || (previous && previous.imdb) || 0,
            image: getImage(media.image || (previous && previous.image) || ""),
            cover: getImage(media.cover || (previous && previous.cover) || ""),
            backdrop: getImage(media.backdrop || (previous && previous.backdrop) || ""),
            sources: type === "movie"
                ? (media.sources && media.sources.length
                    ? media.sources
                    : (previous && previous.sources) || [])
                : [],
            position: previous ? previous.position || 0 : 0,
            duration: previous ? previous.duration || 0 : 0,
            lastQualityLabel: previous ? previous.lastQualityLabel || "" : "",
            lastSeasonTitle: previous ? previous.lastSeasonTitle || "" : "",
            lastQualityTitle: previous ? previous.lastQualityTitle || "" : "",
            lastEpisodeTitle: previous ? previous.lastEpisodeTitle || "" : "",
            lastEpisodeIndex: previous ? previous.lastEpisodeIndex || 0 : 0
        };

        items.unshift(entry);
        items = items.slice(0, 10);

        saveRecentMedia(items);

        dataByRow.recent = items;

        renderRow(0, function () {
            updateSelection();
            updateStatus();
        });
    }


    function savePlaybackProgress(position, duration) {
        if (!currentPlaybackMedia) return;

        var media = currentPlaybackMedia;
        var items = loadRecentMedia();
        var type = media.type === "serie" ? "serie" : "movie";
        var id = String(media.id || media.title);

        var entry = null;

        for (var i = 0; i < items.length; i++) {
            if (
                String(items[i].id || items[i].title) === id &&
                items[i].type === type
            ) {
                entry = items[i];
                break;
            }
        }

        if (!entry) {
            rememberRecentMedia(media);
            items = loadRecentMedia();

            for (var j = 0; j < items.length; j++) {
                if (
                    String(items[j].id || items[j].title) === id &&
                    items[j].type === type
                ) {
                    entry = items[j];
                    break;
                }
            }
        }

        if (!entry) return;

        entry.position = Math.max(0, position || 0);
        entry.duration = Math.max(0, duration || 0);

        if (type === "serie" && seriesSeasons[selectedSeasonIndex]) {
            var season = seriesSeasons[selectedSeasonIndex];
            var quality = season.qualities[selectedQualityIndex];
            var episode = quality && quality.episodes[selectedEpisodeIndex];

            entry.lastSeasonTitle = season.title;
            entry.lastQualityTitle = quality ? quality.title : "";
            entry.lastEpisodeTitle = episode ? episode.title || "" : "";
            entry.lastEpisodeIndex = selectedEpisodeIndex;
        }

        if (type === "movie" && movieSources[selectedMovieQualityIndex]) {
            entry.lastQualityLabel = getMovieQualityLabel(
                movieSources[selectedMovieQualityIndex]
            );
        }

        saveRecentMedia(items);

        dataByRow.recent = items;
    }

    function createMediaCard(media, index, onClick) {
        var card = document.createElement("div");

        card.className = "card";
        card.setAttribute("data-index", index);
        card.textContent = media.title;

        var poster = getImage(media.image || media.cover || media.backdrop);

        if (poster) {
            card.style.backgroundImage =
                "linear-gradient(to top,rgba(0,0,0,.24),rgba(0,0,0,.05)),url('" +
                poster.replace(/'/g, "%27") +
                "')";
        }

        if (media.imdb > 0) {
            var rating = document.createElement("div");

            rating.className = "card-rating";
            rating.textContent = "★ " + media.imdb.toFixed(1);

            card.appendChild(rating);
        }

        if (onClick) {
            card.addEventListener("click", onClick);
        }

        return card;
    }

    function renderRow(rowIndex, done) {
        var config = ROWS[rowIndex];
        var container = document.getElementById(config.listId);
        var items = dataByRow[config.key] || [];

        var index = 0;
        var batchSize = 8;

        container.innerHTML = "";

        if (!items.length) {
            if (config.key === "recent") {
                var section = document.getElementById(config.sectionId);
                if (section) section.style.display = "none";
            } else {
                var empty = document.createElement("div");
                empty.className = "card";
                empty.textContent = "محتوایی دریافت نشد.";
                empty.style.flexBasis = "260px";
                empty.style.height = "100px";
                container.appendChild(empty);
            }

            if (done) done();
            return;
        }

        var section = document.getElementById(config.sectionId);
        if (section) section.style.display = "";

        function renderBatch() {
            var end = Math.min(index + batchSize, items.length);

            while (index < end) {
                var i = index++;
                var media = items[i];
                var card = document.createElement("div");

                card.className = "card";
                card.setAttribute("data-index", i);
                card.textContent = media.title;

                if (config.key === "recent") {
                    var deleteButton = document.createElement("button");

                    deleteButton.type = "button";
                    deleteButton.className = "recent-delete-button";
                    deleteButton.setAttribute("aria-label", "حذف از لیست");

                    deleteButton.addEventListener("click", function (event) {
                        event.stopPropagation();
                        deleteRecentMedia(i);
                    });

                    card.appendChild(deleteButton);
                }

                var poster = getImage(media.image || media.cover || media.backdrop);

                if (poster) {
                    card.style.backgroundImage =
                        "linear-gradient(to top,rgba(0, 0, 0, 0.24),rgba(0,0,0,.05)),url('" +
                        poster.replace(/'/g, "%27") +
                        "')";
                }

                if (media.imdb > 0) {
                    var rating = document.createElement("div");

                    rating.className = "card-rating";
                    rating.textContent = "★ " + media.imdb.toFixed(1);

                    card.appendChild(rating);
                }

                container.appendChild(card);
            }

            if (index < items.length) {
                setTimeout(renderBatch, 0);
            } else {
                if (config.key !== "recent") {
                    var moreButton = document.createElement("button");

                    moreButton.type = "button";
                    moreButton.className = "more-row-link";
                    moreButton.textContent = "بیشتر...";

                    moreButton.addEventListener("click", function () {
                        openMoreRow(rowIndex);
                    });

                    container.appendChild(moreButton);
                }

                if (done) done();
            }
        }

        renderBatch();
    }

    function renderMoreBatch() {
        if (!moreOpen) return;

        var end = Math.min(moreRendered + 10, moreItems.length);

        while (moreRendered < end) {
            (function (index) {
                var media = moreItems[index];

                var card = createMediaCard(media, index, function () {
                    openMoreResult(index);
                });

                moreResultsContainer.appendChild(card);
            })(moreRendered);

            moreRendered++;
        }

        updateMoreSelection();
        updateMoreStatus();
        if (
            moreHasMore &&
            !moreLoading &&
            moreItems.length - moreRendered <= 30
        ) {
            loadMorePage();
        }
    }

    function updateMoreStatus() {
        if (moreLoading) {
            moreStatus.textContent = "در حال دریافت عنوان‌های بیشتر...";
            return;
        }

        if (moreHasMore || moreRendered < moreItems.length) {
            moreStatus.textContent =
                moreItems.length + " عنوان دریافت شده؛ برای دیدن موارد بعدی پایین بروید.";
            return;
        }

        moreStatus.textContent = moreItems.length
            ? "همه عنوان‌ها نمایش داده شدند."
            : "عنوانی برای نمایش پیدا نشد.";
    }

    function showMoreLoadingCard() {
        if (!moreOpen) return;

        var existing = document.getElementById("more-loading-card");

        if (existing) return;

        var card = document.createElement("div");

        card.id = "more-loading-card";
        card.className = "card more-loading-card";
        card.setAttribute("aria-hidden", "true");

        moreResultsContainer.appendChild(card);
    }

    function hideMoreLoadingCard() {
        var card = document.getElementById("more-loading-card");

        if (card && card.parentNode) {
            card.parentNode.removeChild(card);
        }
    }

    function loadMorePage() {
        if (!moreOpen || moreLoading || !moreHasMore || moreRowIndex < 0) {
            return;
        }

        moreLoading = true;
        updateMoreStatus();
        showMoreLoadingCard();

        var requestedPage = morePage + 1;
        var requestId = moreRequestId;
        var config = ROWS[moreRowIndex];

        DigiMoviezAPI.getHomePage(requestedPage, function (error, lists, itemCount) {
            if (!moreOpen || requestId !== moreRequestId) return;

            if (error) {
                moreLoading = false;
                moreHasMore = true;

                hideMoreLoadingCard();

                moreStatus.textContent = "دریافت صفحه بعد ناموفق بود؛ برای تلاش مجدد پایین بروید.";
                console.log("[DigiMoviez More] " + error.message);

                updateMoreSelection();
                return;
            }

            morePage = requestedPage;
            moreHasMore = itemCount >= 20;

            var rawItems = lists[config.key] || [];

            normalizeListAsync(rawItems, config.type, function (normalizedItems) {
                if (!moreOpen || requestId !== moreRequestId) return;

                moreLoading = false;
                hideMoreLoadingCard();

                for (var i = 0; i < normalizedItems.length; i++) {
                    moreItems.push(normalizedItems[i]);
                }

                if (!normalizedItems.length && moreHasMore) {
                    loadMorePage();
                    return;
                }

                renderMoreBatch();
            });
        });
    }

    function handleMoreScroll() {
        if (!moreOpen || moreLoading) return;

        var remaining =
            moreScreen.scrollHeight -
            moreScreen.scrollTop -
            moreScreen.clientHeight;

        if (remaining > 900) return;

        if (moreRendered < moreItems.length) {
            renderMoreBatch();
            return;
        }

        if (moreHasMore) {
            loadMorePage();
        }
    }

    function openMoreRow(rowIndex) {
        if (rowIndex < 0 || rowIndex >= ROWS.length) return;

        var config = ROWS[rowIndex];
        var rowItems = dataByRow[config.key] || [];

        moreRequestId++;
        moreOpen = true;
        moreRowIndex = rowIndex;

        moreItems = rowItems.slice(0);
        moreRendered = 0;
        morePage = 1;
        moreHasMore = homePageItemCount >= 20;
        moreLoading = false;
        selectedMoreIndex = 0;
        hideMoreLoadingCard();
        homeReturnSelected = Math.min(
            selected,
            Math.max(0, rowItems.length - 1)
        );

        homeReturnScrollTop = document.getElementById("app").scrollTop;

        if (config.key === "movies") {
            moreTitle.textContent = "همه فیلم‌ها";
        } else if (config.key === "series") {
            moreTitle.textContent = "همه سریال‌ها";
        } else if (config.key === "top") {
            moreTitle.textContent = "برترین فیلم‌ها";
        } else {
            moreTitle.textContent = "همه انیمیشن‌ها";
        }

        moreResultsContainer.innerHTML = "";

        document.getElementById("app").style.display = "none";
        searchScreen.style.display = "none";
        moreScreen.style.display = "block";
        moreScreen.scrollTop = 0;

        renderMoreBatch();

        if (moreRendered < 10 && moreHasMore) {
            loadMorePage();
        }
    }

    function updateMoreSelection() {
        var cards = moreResultsContainer.querySelectorAll(".card[data-index]");
        var selectedCard = null;

        for (var i = 0; i < cards.length; i++) {
            var cardIndex = Number(cards[i].getAttribute("data-index"));
            var isSelected = cardIndex === selectedMoreIndex;

            cards[i].classList.toggle("active", isSelected);

            if (isSelected) {
                selectedCard = cards[i];
            }
        }

        if (selectedCard) {
            var screenRect = moreScreen.getBoundingClientRect();
            var cardRect = selectedCard.getBoundingClientRect();

            if (cardRect.bottom > screenRect.bottom - 65) {
                moreScreen.scrollTop +=
                    cardRect.bottom - (screenRect.bottom - 65);
            } else if (cardRect.top < screenRect.top + 25) {
                moreScreen.scrollTop -=
                    screenRect.top + 25 - cardRect.top;
            }
        }

        if (
            selectedMoreIndex >= moreRendered - 5 &&
            moreRendered < moreItems.length
        ) {
            renderMoreBatch();
        } else if (
            selectedMoreIndex >= moreRendered - 3 &&
            moreRendered === moreItems.length &&
            moreHasMore
        ) {
            loadMorePage();
        }
    }

    function moveMoreSelection(direction) {
        var cards = moreResultsContainer.querySelectorAll(".card[data-index]");
        var currentCard = null;

        for (var i = 0; i < cards.length; i++) {
            if (Number(cards[i].getAttribute("data-index")) === selectedMoreIndex) {
                currentCard = cards[i];
                break;
            }
        }

        if (!currentCard) {
            console.log("[DigiMoviez More] Selected card not found:", selectedMoreIndex);
            return false;
        }

        var currentRect = currentCard.getBoundingClientRect();
        var currentX = currentRect.left + currentRect.width / 2;
        var currentY = currentRect.top + currentRect.height / 2;

        var bestIndex = -1;
        var bestScore = Infinity;

        for (var i = 0; i < cards.length; i++) {
            var cardIndex = Number(cards[i].getAttribute("data-index"));

            if (cardIndex === selectedMoreIndex) continue;

            var rect = cards[i].getBoundingClientRect();
            var x = rect.left + rect.width / 2;
            var y = rect.top + rect.height / 2;

            var dx = x - currentX;
            var dy = y - currentY;

            var primary;
            var secondary;

            if (direction === "left") {
                if (dx >= -5) continue;
                primary = Math.abs(dx);
                secondary = Math.abs(dy);
            } else if (direction === "right") {
                if (dx <= 5) continue;
                primary = Math.abs(dx);
                secondary = Math.abs(dy);
            } else if (direction === "up") {
                if (dy >= -5) continue;
                primary = Math.abs(dy);
                secondary = Math.abs(dx);
            } else {
                if (dy <= 5) continue;
                primary = Math.abs(dy);
                secondary = Math.abs(dx);
            }

            var score = primary + secondary * 2;

            if (score < bestScore) {
                bestScore = score;
                bestIndex = cardIndex;
            }
        }

        if (bestIndex === -1) {
            if (direction === "down") {
                if (moreRendered < moreItems.length) {
                    renderMoreBatch();
                } else if (moreHasMore) {
                    loadMorePage();
                }
            }

            return false;
        }

        selectedMoreIndex = bestIndex;
        updateMoreSelection();

        return true;
    }

    function openMoreResult(index) {
        var media = moreItems[index];

        if (!media) return;

        selectedMoreIndex = index;

        returnToMore = true;
        moreOpen = false;
        moreRequestId++;
        moreLoading = false;

        hideMoreLoadingCard();

        moreScreen.style.display = "none";

        openDetails(media, false);
    }

    function closeMoreRow() {
        moreOpen = false;
        moreRequestId++;
        moreLoading = false;
        hideMoreLoadingCard();
        moreScreen.style.display = "none";

        var appElement = document.getElementById("app");

        appElement.style.display = "block";
        appElement.scrollTop = homeReturnScrollTop;

        selectedRow = moreRowIndex;
        selected = homeReturnSelected;
        heroSelected = false;
        recentDeleteFocused = false;

        updateSelection();
    }

    moreScreen.addEventListener("scroll", handleMoreScroll);


    function loadDigiMoviezHome() {
        dataByRow.recent = loadRecentMedia();

        status.textContent = "در حال دریافت فیلم‌ها و سریال‌ها...";

        DigiMoviezAPI.getHome(function (error, lists, itemCount) {
            if (error) {
                status.textContent = "دریافت اطلاعات از DigiMoviez ناموفق بود.";
                console.log("[DigiMoviez] " + error.message);
                updateStatus();
                return;
            }

            homePageItemCount = itemCount || 0;

            var pending = 4;
            var heroShown = false;

            function finishRow(key, raw, type) {
                normalizeListAsync(raw, type, function (list) {
                    dataByRow[key] = list;

                    if (key === "movies" && !heroShown && list.length) {
                        heroShown = true;

                        var randomIndex = Math.floor(
                            Math.random() * list.length
                        );

                        showBanner(list[randomIndex], false);
                    }

                    pending--;

                    if (pending !== 0) return;

                    var rowIndex = 0;

                    function renderNext() {
                        if (rowIndex >= ROWS.length) {
                            selectedRow = dataByRow.recent.length ? 0 : 1;
                            selected = 0;
                            heroSelected = true;

                            updateSelection();
                            updateStatus();
                            return;
                        }

                        var currentIndex = rowIndex++;

                        renderRow(currentIndex, renderNext);
                    }

                    if (pending === 0 && rowIndex === 0) {
                        renderNext();
                    }
                });
            }

            finishRow("movies", lists.movies, "movie");
            finishRow("series", lists.series, "serie");
            finishRow("top", lists.top, "movie");
            finishRow("anime", lists.anime, "movie");
        });
    }


    function openSearch() {
        searchOpen = true;
        searchFocusArea = "input";
        selectedSearchIndex = 0;
        searchResults = [];

        document.getElementById("app").style.display = "none";
        searchScreen.style.display = "block";

        searchInput.value = "";
        searchInput.blur();

        searchResultsContainer.innerHTML = "";
        searchStatus.textContent = "نام فیلم یا سریال را جست‌وجو کنید.";
    }

    function closeSearch(keepState) {
        searchOpen = false;
        searchScreen.style.display = "none";
        document.getElementById("app").style.display = "block";

        if (!keepState) {
            searchResults = [];
            selectedSearchIndex = 0;
            searchResultsContainer.innerHTML = "";
            returnToSearch = false;
        }

        updateSelection();
    }

    function searchMedia(query) {
        query = String(query || "").trim();

        if (!query) {
            searchStatus.textContent = "عبارت جست‌وجو را وارد کنید.";
            return;
        }

        searchFocusArea = "input";
        searchResults = [];
        selectedSearchIndex = 0;

        searchResultsContainer.innerHTML = "";
        searchStatus.textContent = "در حال جست‌وجو...";

        DigiMoviezAPI.search(query, function (error, raw) {
            if (!searchOpen) return;

            if (error) {
                searchStatus.textContent = "جست‌وجو ناموفق بود.";
                return;
            }

            normalizeListAsync(raw, "movie", function (list) {
                if (!searchOpen) return;

                searchResults = list;
                selectedSearchIndex = 0;
                searchFocusArea = list.length ? "results" : "input";

                if (list.length) {
                    searchInput.blur();
                }

                renderSearchResults();

                searchStatus.textContent = list.length
                    ? list.length + " نتیجه پیدا شد."
                    : "نتیجه‌ای پیدا نشد.";
            });
        });
    }

    function renderSearchResults() {
        searchResultsContainer.innerHTML = "";

        if (!searchResults.length) return;

        for (var i = 0; i < searchResults.length; i++) {
            (function (index) {
                var media = searchResults[index];
                var card = document.createElement("div");

                card.className = "card";
                card.setAttribute("data-index", index);
                card.textContent = media.title;

                var poster = getImage(media.image || media.cover || media.backdrop);

                if (poster) {
                    card.style.backgroundImage =
                        "linear-gradient(to top,rgba(0,0,0,.24),rgba(0,0,0,.05)),url('" +
                        poster.replace(/'/g, "%27") +
                        "')";
                }

                if (media.imdb > 0) {
                    var rating = document.createElement("div");

                    rating.className = "card-rating";
                    rating.textContent = "★ " + media.imdb.toFixed(1);

                    card.appendChild(rating);
                }

                card.addEventListener("click", function () {
                    openSearchResult(index);
                });

                searchResultsContainer.appendChild(card);
            })(i);
        }

        updateSearchSelection();
    }

    function updateSearchSelection() {
        var cards = searchResultsContainer.querySelectorAll(".card");

        for (var i = 0; i < cards.length; i++) {
            cards[i].classList.toggle("active", i === selectedSearchIndex);
        }

        var selectedCard = cards[selectedSearchIndex];

        if (!selectedCard) return;

        var containerRect = searchScreen.getBoundingClientRect();
        var cardRect = selectedCard.getBoundingClientRect();
        var bottomSpace = 55;
        var topSpace = 30;

        if (cardRect.bottom > containerRect.bottom - bottomSpace) {
            searchScreen.scrollTop +=
                cardRect.bottom - (containerRect.bottom - bottomSpace);
        } else if (cardRect.top < containerRect.top + topSpace) {
            searchScreen.scrollTop -= containerRect.top + topSpace - cardRect.top;
        }

        var maxScroll = searchScreen.scrollHeight - searchScreen.clientHeight;

        if (searchScreen.scrollTop > maxScroll) {
            searchScreen.scrollTop = Math.max(0, maxScroll);
        }
    }

    function openSearchResult(index) {
        var media = searchResults[index];

        if (!media) return;

        returnToSearch = true;
        closeSearch(true);
        openDetails(media);
    }

    searchForm.addEventListener("submit", function (event) {
        event.preventDefault();
        searchMedia(searchInput.value);
    });

    searchOpenButton.addEventListener("click", function () {
        openSearch();
    });

    function updateStatus() {
        var total = 0;

        for (var i = 0; i < ROWS.length; i++) {
            total += dataByRow[ROWS[i].key].length;
        }

        if (total) {
            status.style.display = "none";
        } else {
            status.style.display = "block";
            status.textContent = "در حال دریافت اطلاعات از سرورهای بیسنور...";
        }
    }

    function formatPlayerTime(milliseconds) {
        var totalSeconds = Math.floor(milliseconds / 1000);

        var hours = Math.floor(totalSeconds / 3600);
        var minutes = Math.floor((totalSeconds % 3600) / 60);
        var seconds = totalSeconds % 60;

        function pad(value) {
            return value < 10 ? "0" + value : String(value);
        }

        if (hours > 0) {
            return pad(hours) + ":" + pad(minutes) + ":" + pad(seconds);
        }

        return pad(minutes) + ":" + pad(seconds);
    }

    function getActiveVideo() {
        return document.getElementById("html-player");
    }

    function getPlayerCurrentTime() {
        try {
            if (playerEngine === "html5" || playerEngine === "hls") {
                var video = getActiveVideo();

                return video
                    ? Math.floor((video.currentTime || 0) * 1000)
                    : 0;
            }

            if (playerEngine === "avplay" &&
                window.webapis && webapis.avplay) {
                return webapis.avplay.getCurrentTime() || 0;
            }
        } catch (e) {
            console.log("[Bisnor Player] Current time error:", e.message);
        }

        return 0;
    }

    function getPlayerDuration() {
        try {
            if (playerEngine === "html5" || playerEngine === "hls") {
                var video = getActiveVideo();

                if (video && isFinite(video.duration) && video.duration > 0) {
                    return Math.floor(video.duration * 1000);
                }

                return 0;
            }

            if (playerEngine === "avplay" &&
                window.webapis && webapis.avplay) {
                return webapis.avplay.getDuration() || 0;
            }
        } catch (e) {
            console.log("[Bisnor Player] Duration error:", e.message);
        }

        return 0;
    }

    function seekPlayerTo(milliseconds) {
        try {
            if (playerEngine === "html5" || playerEngine === "hls") {
                var video = getActiveVideo();

                if (video) {
                    video.currentTime = Math.max(0, milliseconds / 1000);
                }

                return;
            }

            if (playerEngine === "avplay" &&
                window.webapis && webapis.avplay) {
                webapis.avplay.seekTo(
                    milliseconds,
                    function () {
                        console.log("[Bisnor Player] AVPlay seek completed");
                    },
                    function (error) {
                        console.log("[Bisnor Player] AVPlay seek error:", error);
                    }
                );
            }
        } catch (e) {
            console.log("[Bisnor Player] Seek error:", e.message);
        }
    }

    function stopAvPlayback() {
        if (!window.webapis || !webapis.avplay) return;

        try {
            var state = webapis.avplay.getState();

            if (state !== "NONE") {
                try {
                    webapis.avplay.stop();
                } catch (stopError) { }

                try {
                    webapis.avplay.close();
                } catch (closeError) { }
            }
        } catch (e) {
            console.log("[Bisnor Player] AVPlay cleanup:", e.message);
        }
    }

    function destroyBrowserPlayer() {
        clearSubtitleRendering();
        if (hlsPlayer) {
            try {
                hlsPlayer.destroy();
            } catch (e) {
                console.log("[Bisnor HLS] Destroy error:", e.message);
            }

            hlsPlayer = null;
        }

        var video = getActiveVideo();

        if (video) {
            video.pause();
            video.onloadedmetadata = null;
            video.onloadeddata = null;
            video.onplaying = null;
            video.ontimeupdate = null;
            video.onwaiting = null;
            video.onerror = null;
            video.onended = null;
            video.removeAttribute("src");

            try {
                video.load();
            } catch (e) { }

            video.style.display = "none";
        }
    }

    function getSubtitleDisplayName(caption) {
        var values = [
            caption.label,
            caption.lang
        ];

        for (var i = 0; i < values.length; i++) {
            var label = String(values[i] || "").trim().toUpperCase();

            if (
                label === "UN" ||
                label === "PE" ||
                label === "PER" ||
                label === "FA" ||
                label === "FAR" ||
                label === "FAS" ||
                label === "FA-IR" ||
                label.indexOf("FA-") === 0
            ) {
                return "فارسی";
            }
        }

        var fallback = caption.label || caption.lang || "Subtitle";
        return fallback;
    }


    function registerBrowserAudioTracks() {
        if (!playerOpen) return;

        var tracks = [];
        var isHls = playerEngine === "hls";

        if (isHls && hlsPlayer) {
            tracks = hlsPlayer.audioTracks || [];
        } else if (playerEngine === "html5") {
            var video = getActiveVideo();

            if (video && video.audioTracks) {
                tracks = video.audioTracks;
            }
        } else {
            return;
        }

        var engine = isHls ? "hls" : "html5";
        var existingTracks = [];

        for (var i = 0; i < tracks.length; i++) {
            var track = tracks[i];

            if (!track) continue;

            var language = track.lang ||
                track.language ||
                "";

            var label = track.name ||
                track.label ||
                language ||
                ("Audio " + (i + 1));

            var trackIndex = i;

            var audioTrack = {
                label: label,
                lang: language,
                engine: engine,
                engineTrackIndex: trackIndex
            };

            existingTracks.push(audioTrack);

            if (
                track.enabled === true ||
                (isHls && hlsPlayer.audioTrack === i)
            ) {
                selectedAudioTrackIndex = trackIndex;
            }
        }

        if (existingTracks.length) {
            playerAudioTracks = existingTracks;

            if (
                selectedAudioTrackIndex < 0 ||
                selectedAudioTrackIndex >= tracks.length
            ) {
                selectedAudioTrackIndex = isHls
                    ? hlsPlayer.audioTrack
                    : 0;
            }
        }

        updateSubtitleButton();

        if (subtitleMenuOpen) {
            renderSubtitleMenu();
        }

        console.log(
            "[Bisnor Browser] Audio tracks:",
            playerAudioTracks
        );
    }


    function registerHtml5SubtitleTracks() {
        var video = getActiveVideo();

        if (!video || !video.textTracks || !playerOpen) return;

        var tracks = video.textTracks;
        var defaultTrackIndex = -1;

        for (var i = 0; i < tracks.length; i++) {
            var track = tracks[i];

            if (
                !track ||
                (track.kind !== "subtitles" && track.kind !== "captions")
            ) {
                continue;
            }

            var alreadyRegistered = false;

            for (var j = 0; j < playerSubtitleData.length; j++) {
                if (playerSubtitleData[j] &&
                    playerSubtitleData[j].html5Track === track) {
                    alreadyRegistered = true;
                    break;
                }
            }

            track.mode = "hidden";

            if (alreadyRegistered) continue;

            var caption = {
                label: track.label || track.language || ("Subtitle " + (i + 1)),
                lang: track.language || "",
                isHtml5Track: true,
                default: track.default === true
            };

            playerCaptions.push(caption);

            playerSubtitleData.push({
                caption: caption,
                html5Track: track,
                cues: [],
                activeCueIndex: -1
            });

            if (caption.default && defaultTrackIndex < 0) {
                defaultTrackIndex = playerCaptions.length - 1;
            }
        }

        if (selectedSubtitleIndex < 0 && defaultTrackIndex >= 0) {
            selectedSubtitleIndex = defaultTrackIndex;
        }

        updateSubtitleButton();

        if (subtitleMenuOpen) {
            renderSubtitleMenu();
        }

        if (!subtitleOverlayTimer && playerCaptions.length) {
            subtitleOverlayTimer = setInterval(function () {
                if (!playerOpen || playerEngine !== "html5") return;

                updateSubtitleOverlay(getPlayerCurrentTime() / 1000);
            }, 200);
        }

        console.log("[Bisnor HTML5] Subtitle tracks:", tracks.length);
    }




    function registerAvPlaySubtitleTracks() {
        if (
            playerEngine !== "avplay" ||
            !window.webapis ||
            !webapis.avplay ||
            !playerOpen
        ) {
            return;
        }

        try {
            var tracks = webapis.avplay.getTotalTrackInfo() || [];
            var defaultTrackIndex = -1;

            for (var i = 0; i < tracks.length; i++) {
                var track = tracks[i];

                if (!track) continue;

                var type = String(track.type || "").toUpperCase();
                var extra = track.extra_info || {};

                if (typeof extra === "string") {
                    try {
                        extra = JSON.parse(extra);
                    } catch (e) {
                        extra = {};
                    }
                }

                var language = extra.track_lang ||
                    extra.language ||
                    extra.lang ||
                    "";

                var label = extra.track_name ||
                    extra.name ||
                    extra.label ||
                    language ||
                    (type === "AUDIO"
                        ? "Audio " + (i + 1)
                        : "Subtitle " + (i + 1));

                if (type === "TEXT") {
                    var existingSubtitle = false;

                    for (var j = 0; j < playerCaptions.length; j++) {
                        if (
                            playerCaptions[j] &&
                            playerCaptions[j].isAvplayTrack &&
                            playerCaptions[j].avplayTrackIndex === track.index
                        ) {
                            existingSubtitle = true;
                            break;
                        }
                    }

                    if (existingSubtitle) continue;

                    var caption = {
                        label: label,
                        lang: language,
                        isAvplayTrack: true,
                        avplayTrackIndex: track.index,
                        default: false
                    };

                    playerCaptions.push(caption);

                    playerSubtitleData.push({
                        caption: caption,
                        avplayTrackIndex: track.index,
                        cues: [],
                        activeCueIndex: -1
                    });

                    if (defaultTrackIndex < 0) {
                        defaultTrackIndex = playerCaptions.length - 1;
                    }
                }

                if (type === "AUDIO") {
                    var existingAudio = false;

                    for (var a = 0; a < playerAudioTracks.length; a++) {
                        if (
                            playerAudioTracks[a] &&
                            playerAudioTracks[a].avplayTrackIndex === track.index
                        ) {
                            existingAudio = true;
                            break;
                        }
                    }

                    if (existingAudio) continue;

                    var isActive =
                        extra.is_active === true ||
                        String(extra.is_active).toLowerCase() === "true" ||
                        extra.active === true ||
                        String(extra.active).toLowerCase() === "true";

                    playerAudioTracks.push({
                        label: label,
                        lang: language,
                        engine: "avplay",
                        engineTrackIndex: track.index,
                        avplayTrackIndex: track.index
                    });

                    if (isActive) {
                        selectedAudioTrackIndex = track.index;
                    }
                }
            }

            if (
                selectedAudioTrackIndex < 0 &&
                playerAudioTracks.length === 1
            ) {
                selectedAudioTrackIndex =
                    playerAudioTracks[0].avplayTrackIndex;
            }

            if (
                selectedSubtitleIndex < 0 &&
                defaultTrackIndex >= 0
            ) {
                setSubtitleTrack(defaultTrackIndex);
            }

            updateSubtitleButton();

            if (subtitleMenuOpen) {
                renderSubtitleMenu();
            }

            console.log("[Bisnor AVPlay] Subtitle tracks:", playerCaptions);
            console.log("[Bisnor AVPlay] Audio tracks:", playerAudioTracks);

        } catch (e) {
            console.log("[Bisnor AVPlay] Track detection error:", e.message);
        }
    }




    function registerHlsSubtitleTracks(tracks) {
        if (!tracks || !tracks.length || !playerOpen) return;

        var externalCaptions = playerCaptions.filter(
            function (caption) {
                return !caption.isHlsTrack;
            }
        );

        playerCaptions = externalCaptions;
        playerSubtitleData.length = externalCaptions.length;

        var defaultTrackIndex = -1;

        for (var i = 0; i < tracks.length; i++) {
            var track = tracks[i];

            if (!track) continue;

            var caption = {
                label: track.name || track.lang || ("Subtitle " + (i + 1)),
                lang: track.lang || "",
                isHlsTrack: true,
                hlsTrackId: track.id,
                default: track.default === true
            };

            playerCaptions.push(caption);
            playerSubtitleData.push({
                caption: caption,
                type: "hls",
                cues: [],
                activeCueIndex: -1
            });

            if (caption.default && defaultTrackIndex < 0) {
                defaultTrackIndex = playerCaptions.length - 1;
            }
        }

        if (
            selectedSubtitleIndex < 0 &&
            externalCaptions.length === 0 &&
            playerCaptions.length > 0
        ) {
            selectedSubtitleIndex =
                defaultTrackIndex >= 0
                    ? defaultTrackIndex
                    : 0;
        }

        if (
            selectedSubtitleIndex >= 0 &&
            playerCaptions[selectedSubtitleIndex] &&
            playerCaptions[selectedSubtitleIndex].isHlsTrack
        ) {
            hlsPlayer.subtitleTrack =
                playerCaptions[selectedSubtitleIndex].hlsTrackId;
        } else if (hlsPlayer) {
            hlsPlayer.subtitleTrack = -1;
        }

        updateSubtitleButton();

        if (subtitleMenuOpen) {
            renderSubtitleMenu();
        }

        console.log(
            "[Bisnor HLS] Subtitle tracks detected:",
            tracks
        );
    }

    function updateSubtitleButton() {

    }


    function renderSubtitleMenu() {
        var container = document.getElementById("player-subtitle-options");
        if (!container) return;

        container.innerHTML = "";

        var subtitleSection = document.createElement("div");
        subtitleSection.className = "subtitle-menu-section";

        var subtitleHeading = document.createElement("div");
        subtitleHeading.className = "subtitle-section-heading";
        subtitleHeading.textContent = "زیرنویس";
        subtitleSection.appendChild(subtitleHeading);

        var offOption = document.createElement("div");
        offOption.className = "subtitle-option";
        offOption.textContent = "خاموش";
        if (selectedSubtitleIndex < 0) offOption.className += " active";
        subtitleSection.appendChild(offOption);

        for (var i = 0; i < playerCaptions.length; i++) {
            var caption = playerCaptions[i];
            var option = document.createElement("div");
            option.className = "subtitle-option";
            option.textContent = getSubtitleDisplayName(caption);
            if (i === selectedSubtitleIndex) option.className += " active";
            subtitleSection.appendChild(option);
        }

        container.appendChild(subtitleSection);

        if (playerAudioTracks.length) {
            var audioSection = document.createElement("div");
            audioSection.className = "subtitle-menu-section";

            var audioHeading = document.createElement("div");
            audioHeading.className = "subtitle-section-heading";
            audioHeading.textContent = "انتخاب صوت";
            audioSection.appendChild(audioHeading);

            for (var a = 0; a < playerAudioTracks.length; a++) {
                var audioTrack = playerAudioTracks[a];
                var audioOption = document.createElement("div");
                audioOption.className = "subtitle-option";
                audioOption.textContent = audioTrack.label || audioTrack.lang || ("Audio " + (a + 1));

                var audioIndex = audioTrack.engineTrackIndex !== undefined
                    ? audioTrack.engineTrackIndex
                    : audioTrack.avplayTrackIndex;

                if (audioIndex === selectedAudioTrackIndex) {
                    audioOption.className += " active";
                }

                audioSection.appendChild(audioOption);
            }

            container.appendChild(audioSection);
        }

        var sections = container.querySelectorAll(".subtitle-menu-section");

        for (var s = 0; s < sections.length; s++) {
            sections[s].classList.toggle(
                "selected-section",
                (s === 0 && subtitleMenuSection === "subtitles") ||
                (s === 1 && subtitleMenuSection === "audio")
            );
        }
    }



    function setAudioTrack(index) {
        if (
            index < 0 ||
            index >= playerAudioTracks.length
        ) {
            return;
        }

        var selectedTrack = playerAudioTracks[index];

        if (!selectedTrack) return;

        try {
            if (
                selectedTrack.engine === "avplay" ||
                (playerEngine === "avplay" && selectedTrack.avplayTrackIndex !== undefined)
            ) {
                webapis.avplay.setSelectTrack(
                    "AUDIO",
                    selectedTrack.avplayTrackIndex
                );

                selectedAudioTrackIndex =
                    selectedTrack.avplayTrackIndex;

            } else if (
                selectedTrack.engine === "hls" &&
                playerEngine === "hls" &&
                hlsPlayer
            ) {
                hlsPlayer.audioTrack =
                    selectedTrack.engineTrackIndex;

                selectedAudioTrackIndex =
                    selectedTrack.engineTrackIndex;

            } else if (
                selectedTrack.engine === "html5" &&
                playerEngine === "html5"
            ) {
                var video = getActiveVideo();

                if (!video || !video.audioTracks) return;

                for (var i = 0; i < video.audioTracks.length; i++) {
                    video.audioTracks[i].enabled =
                        i === selectedTrack.engineTrackIndex;
                }

                selectedAudioTrackIndex =
                    selectedTrack.engineTrackIndex;

            } else {
                return;
            }

            renderSubtitleMenu();

            console.log(
                "[Bisnor Player] Audio selected:",
                selectedTrack.label
            );

        } catch (e) {
            console.log(
                "[Bisnor Player] Audio selection error:",
                e.message
            );
        }
    }


    function cycleAudioTrack(direction) {
        if (!playerAudioTracks.length) return;

        var currentIndex = -1;

        for (var i = 0; i < playerAudioTracks.length; i++) {
            if (
                (
                    playerAudioTracks[i].engineTrackIndex !== undefined
                        ? playerAudioTracks[i].engineTrackIndex
                        : playerAudioTracks[i].avplayTrackIndex
                ) === selectedAudioTrackIndex
            ) {
                currentIndex = i;
                break;
            }
        }

        currentIndex = (
            currentIndex + direction + playerAudioTracks.length
        ) % playerAudioTracks.length;

        setAudioTrack(currentIndex);
    }


    function openSubtitleMenu() {
        if (!playerCaptions.length && !playerAudioTracks.length) return;
        subtitleMenuSection = playerCaptions.length
            ? "subtitles"
            : "audio";

        subtitleMenuOpen = true;

        var menu = document.getElementById(
            "player-subtitle-menu"
        );

        if (menu) menu.style.display = "block";

        var header = document.querySelector(".player-header");
        var footer = document.querySelector(".player-footer");

        if (header) header.classList.remove("hidden");
        if (footer) footer.classList.remove("hidden");

        renderSubtitleMenu();
        showPlayerFooter();
    }

    function closeSubtitleMenu() {
        subtitleMenuOpen = false;

        var menu = document.getElementById(
            "player-subtitle-menu"
        );

        if (menu) menu.style.display = "none";
    }

    function parseVttTimestamp(value) {
        var match = String(value).trim().match(
            /^(?:(\d+):)?(\d{2}):(\d{2})\.(\d{3})$/
        );

        if (!match) return 0;

        var hours = parseInt(match[1] || "0", 10);
        var minutes = parseInt(match[2], 10);
        var seconds = parseInt(match[3], 10);
        var milliseconds = parseInt(match[4], 10);

        return hours * 3600 +
            minutes * 60 +
            seconds +
            milliseconds / 1000;
    }

    function parseWebVtt(content) {
        var normalized = String(content || "")
            .replace(/^\uFEFF/, "")
            .replace(/\r/g, "");

        var blocks = normalized.split(/\n\s*\n/);
        var cues = [];

        for (var i = 0; i < blocks.length; i++) {
            var lines = blocks[i].split("\n");
            var timingIndex = -1;

            for (var j = 0; j < lines.length; j++) {
                if (lines[j].indexOf("-->") >= 0) {
                    timingIndex = j;
                    break;
                }
            }

            if (timingIndex < 0) continue;

            var timing = lines[timingIndex].split("-->");

            if (timing.length !== 2) continue;

            var startTime = parseVttTimestamp(timing[0].trim());
            var endTime = parseVttTimestamp(
                timing[1].trim().split(/\s+/)[0]
            );

            if (endTime <= startTime) continue;

            var text = lines.slice(timingIndex + 1).join("\n");

            text = text
                .replace(/<[^>]*>/g, "")
                .replace(/&nbsp;/gi, " ")
                .replace(/&quot;/gi, '"')
                .replace(/&#39;/gi, "'")
                .replace(/&lt;/gi, "<")
                .replace(/&gt;/gi, ">")
                .replace(/&amp;/gi, "&")
                .trim();

            if (!text) continue;

            cues.push({
                start: startTime,
                end: endTime,
                text: text
            });
        }

        return cues;
    }


    function updateSubtitleOverlay(timeSeconds) {
        var overlay = document.getElementById("player-subtitle-overlay");

        if (!overlay) return;

        if (selectedSubtitleIndex < 0) {
            overlay.textContent = "";
            overlay.style.display = "none";
            return;
        }

        var selectedCaption = playerCaptions[selectedSubtitleIndex];

        // AVPlay subtitles are rendered by onsubtitlechange.
        // Do not let the cue-based renderer hide them.
        if (
            playerEngine === "avplay" &&
            selectedCaption &&
            selectedCaption.isAvplayTrack
        ) {
            return;
        }

        var data = playerSubtitleData[selectedSubtitleIndex];

        if (data && data.html5Track) {
            var nativeCues = data.html5Track.cues;
            var updatedCues = [];

            if (nativeCues) {
                for (var i = 0; i < nativeCues.length; i++) {
                    var cue = nativeCues[i];

                    updatedCues.push({
                        start: cue.startTime,
                        end: cue.endTime,
                        text: cue.text
                    });
                }
            }

            data.cues = updatedCues;
        }

        if (!data || !data.cues) {
            overlay.textContent = "";
            overlay.style.display = "none";
            return;
        }

        var activeCue = -1;

        for (var i = 0; i < data.cues.length; i++) {
            var cue = data.cues[i];

            if (timeSeconds >= cue.start && timeSeconds < cue.end) {
                activeCue = i;
                break;
            }
        }

        if (data.activeCueIndex === activeCue) return;

        data.activeCueIndex = activeCue;

        if (activeCue < 0) {
            overlay.textContent = "";
            overlay.style.display = "none";
            return;
        }

        var captionLabel = String(data.caption.label || "").toUpperCase();

        overlay.style.direction =
            captionLabel === "ENG" || captionLabel === "EN"
                ? "ltr"
                : "rtl";

        overlay.textContent = data.cues[activeCue].text;
        overlay.style.display = "block";
    }


    function applyBrowserSubtitleSelection() {
        var video = getActiveVideo();

        if (!video || !video.textTracks) return;

        var tracks = video.textTracks;

        for (var i = 0; i < tracks.length; i++) {
            tracks[i].mode = "disabled";
        }

        if (selectedSubtitleIndex < 0) return;

        var data = playerSubtitleData[selectedSubtitleIndex];

        if (!data) return;

        var selectedTrack = data.html5Track ||
            (data.trackElement ? data.trackElement.track : null);

        if (!selectedTrack) return;

        selectedTrack.mode = "hidden";
    }



    function setSubtitleTrack(index) {
        if (index < -1 || index >= playerCaptions.length) {
            return;
        }

        selectedSubtitleIndex = index;

        var selectedCaption =
            index >= 0 ? playerCaptions[index] : null;

        if (playerEngine === "avplay" && window.webapis && webapis.avplay) {
            try {
                if (avplaySubtitleHideTimer) {
                    clearTimeout(avplaySubtitleHideTimer);
                    avplaySubtitleHideTimer = null;
                }

                var overlay = document.getElementById("player-subtitle-overlay");

                if (overlay) {
                    overlay.textContent = "";
                    overlay.style.display = "none";
                }

                if (selectedCaption && selectedCaption.isAvplayTrack) {
                    webapis.avplay.setSilentSubtitle(false);

                    webapis.avplay.setSelectTrack(
                        "TEXT",
                        selectedCaption.avplayTrackIndex
                    );

                    console.log(
                        "[Bisnor AVPlay] Overlay track selected:",
                        selectedCaption.label,
                        selectedCaption.avplayTrackIndex
                    );
                } else {
                    webapis.avplay.setSilentSubtitle(true);
                }
            } catch (e) {
                console.log("[Bisnor AVPlay] Subtitle selection error:", e.message);
            }
        } else if (playerEngine === "hls" && hlsPlayer) {
            hlsPlayer.subtitleTrack =
                selectedCaption && selectedCaption.isHlsTrack
                    ? selectedCaption.hlsTrackId
                    : -1;

            var overlay = document.getElementById("player-subtitle-overlay");

            if (overlay) {
                overlay.textContent = "";
                overlay.style.display = "none";
            }

            if (selectedCaption) {
                var subtitleData = playerSubtitleData[index];

                if (subtitleData) {
                    subtitleData.activeCueIndex = -1;
                }

                updateSubtitleOverlay(getPlayerCurrentTime() / 1000);
            }

        } else {
            applyBrowserSubtitleSelection();

            if (selectedCaption) {
                updateSubtitleOverlay(getPlayerCurrentTime() / 1000);
            }
        }

        updateSubtitleButton();
        renderSubtitleMenu();
    }



    function cycleSubtitleTrack(direction) {
        if (!playerCaptions.length) return;

        var optionCount = playerCaptions.length + 1;
        var currentOption = selectedSubtitleIndex + 1;

        currentOption = (
            currentOption + direction + optionCount
        ) % optionCount;

        setSubtitleTrack(currentOption - 1);
    }

    function clearSubtitleRendering() {
        subtitleRequestId++;
        if (avplaySubtitleHideTimer) {
            clearTimeout(avplaySubtitleHideTimer);
            avplaySubtitleHideTimer = null;
        }
        if (subtitleOverlayTimer) {
            clearInterval(subtitleOverlayTimer);
            subtitleOverlayTimer = null;
        }

        var overlay = document.getElementById(
            "player-subtitle-overlay"
        );

        if (overlay) overlay.textContent = "";

        for (var i = 0; i < playerSubtitleData.length; i++) {
            var data = playerSubtitleData[i];

            if (!data) continue;

            if (data.trackElement && data.trackElement.parentNode) {
                data.trackElement.parentNode.removeChild(
                    data.trackElement
                );
            }

            if (data.blobUrl) {
                try {
                    URL.revokeObjectURL(data.blobUrl);
                } catch (e) { }
            }
        }

        playerSubtitleData = [];
    }

    function resetPlayerSubtitles() {
        clearSubtitleRendering();

        playerCaptions = [];
        selectedSubtitleIndex = -1;
        playerAudioTracks = [];
        selectedAudioTrackIndex = -1;
        subtitleMenuSection = "subtitles";
        closeSubtitleMenu();
        updateSubtitleButton();
    }

    function loadPlayerCaptions() {
        if (!playerCaptions.length || !digiMoviezSessionId) {
            updateSubtitleButton();
            return;
        }

        var requestId = subtitleRequestId;
        playerSubtitleData = new Array(playerCaptions.length);

        for (var i = 0; i < playerCaptions.length; i++) {
            (function (index) {
                var caption = playerCaptions[index];

                if (!caption || !caption.file) return;

                var xhr = new XMLHttpRequest();

                var url =
                    "http://138.124.53.174/digimoviez-session/subtitle" +
                    "?url=" + encodeURIComponent(caption.file);

                xhr.open("GET", url, true);
                xhr.setRequestHeader(
                    "X-Session-ID",
                    digiMoviezSessionId
                );

                xhr.timeout = 25000;

                xhr.onload = function () {
                    if (
                        requestId !== subtitleRequestId ||
                        !playerOpen
                    ) {
                        return;
                    }

                    if (xhr.status < 200 || xhr.status >= 300) {
                        console.log(
                            "[Bisnor Subtitle] Load failed:",
                            caption.file,
                            xhr.status
                        );
                        return;
                    }

                    var vtt = xhr.responseText || "";

                    if (
                        vtt.replace(/^\uFEFF/, "").indexOf("WEBVTT") !== 0
                    ) {
                        console.log(
                            "[Bisnor Subtitle] Invalid VTT:",
                            caption.file
                        );
                        return;
                    }

                    playerSubtitleData[index] = {
                        caption: caption,
                        cues: parseWebVtt(vtt),
                        trackElement: null,
                        blobUrl: null,
                        activeCueIndex: -2
                    };

                    if (!subtitleOverlayTimer) {
                        subtitleOverlayTimer = setInterval(
                            function () {
                                if (!playerOpen) return;

                                if (
                                    playerEngine !== "avplay" &&
                                    playerEngine !== "html5" &&
                                    playerEngine !== "hls"
                                ) {
                                    return;
                                }

                                updateSubtitleOverlay(
                                    getPlayerCurrentTime() / 1000
                                );
                            },
                            200
                        );
                    }

                    updateSubtitleOverlay(
                        getPlayerCurrentTime() / 1000
                    );

                    updateSubtitleButton();
                };

                xhr.onerror = function () {
                    console.log(
                        "[Bisnor Subtitle] Network error:",
                        caption.file
                    );
                };

                xhr.ontimeout = function () {
                    console.log(
                        "[Bisnor Subtitle] Request timeout:",
                        caption.file
                    );
                };

                xhr.send();

            })(i);
        }

        updateSubtitleButton();
    }

    function startBrowserPlayback(url, startPosition, mode) {
        var video = getActiveVideo();
        var playerStatus = document.getElementById("player-status");
        var avElement = document.getElementById("av-player");

        if (!video) {
            playerStatus.textContent = "عنصر HTML5 Video پیدا نشد.";
            return;
        }

        stopAvPlayback();
        destroyBrowserPlayer();

        playerEngine = mode;

        if (avElement) {
            avElement.style.display = "none";
        }

        video.style.display = "block";
        video.controls = false;
        video.autoplay = false;
        video.preload = "auto";
        video.style.position = "absolute";
        video.style.top = "0";
        video.style.right = "0";
        video.style.bottom = "0";
        video.style.left = "0";
        video.style.width = "100%";
        video.style.height = "100%";
        video.style.zIndex = "1";
        video.style.objectFit = "contain";
        video.style.background = "#000";
        video.style.visibility = "visible";
        video.onloadedmetadata = function () {
            var duration = getPlayerDuration();

            document.getElementById("player-duration").textContent =
                formatPlayerTime(duration);

            if (startPosition > 0 && duration > 0) {
                seekPlayerTo(Math.min(startPosition, duration));
            }

            setTimeout(function () {
                if (!playerOpen || playerEngine !== mode) return;

                if (mode === "html5") {
                    registerHtml5SubtitleTracks();
                }

                registerBrowserAudioTracks();
            }, 300);
        };

        if (video.textTracks && !video.__bisnorSubtitleListener) {
            video.__bisnorSubtitleListener = function () {
                if (playerOpen && playerEngine === "html5") {
                    setTimeout(registerHtml5SubtitleTracks, 100);
                }
            };

            video.textTracks.addEventListener(
                "addtrack",
                video.__bisnorSubtitleListener
            );
        }

        video.onplaying = function () {
            playerPlaying = true;
            playerPaused = false;

            playerStatus.textContent = "";

            updatePlayerControls();
            showPlayerFooter();
        };

        video.onwaiting = function () {
            playerStatus.textContent = "در حال بارگذاری...";
        };

        video.onerror = function () {
            var error = video.error;
            var errorCode = error ? error.code : "unknown";

            playerPlaying = false;

            playerStatus.textContent =
                "پخش این فرمت یا کدک در مرورگر پشتیبانی نمی‌شود.";

            updatePlayerControls();

            console.log("[Bisnor HTML5] Playback error:", errorCode);
            console.log("[Bisnor HTML5] Source:", url);
        };

        video.ontimeupdate = function () {
            if (!playerOpen || seekHoldTimer) return;

            var currentTime = getPlayerCurrentTime();
            var duration = getPlayerDuration();

            if (currentTime <= 0) return;

            playerStatus.textContent = "";
            updatePlayerSeekbar(currentTime);

            if (currentTime - lastProgressSavedTime >= 5000) {
                lastProgressSavedTime = currentTime;
                savePlaybackProgress(currentTime, duration);
            }
        };

        video.onended = function () {
            var duration = getPlayerDuration();

            savePlaybackProgress(0, duration);
            closePlayer();
        };

        function beginPlayback() {
            if (!playerOpen) return;

            var result = video.play();

            if (result && typeof result.catch === "function") {
                result.catch(function (error) {
                    playerPlaying = false;
                    playerPaused = false;

                    playerStatus.textContent = "شروع پخش ناموفق بود.";

                    console.log("[Bisnor Player] Play error:", error.message);
                });
            }
        }

        if (mode === "hls") {
            if (!window.Hls || !Hls.isSupported()) {
                playerStatus.textContent = "موتور HLS در این دستگاه در دسترس نیست.";
                return;
            }

            try {
                hlsPlayer = new Hls({
                    enableWorker: false,
                    autoStartLoad: true,
                    debug: false,
                    renderTextTracksNatively: false
                });

                hlsPlayer.on(Hls.Events.AUDIO_TRACKS_UPDATED, function (event, data) {
                    if (!playerOpen || playerEngine !== "hls") return;

                    registerBrowserAudioTracks();
                });

                hlsPlayer.on(Hls.Events.AUDIO_TRACK_SWITCHED, function (event, data) {
                    if (!playerOpen || playerEngine !== "hls") return;

                    if (data && typeof data.id === "number") {
                        selectedAudioTrackIndex = data.id;
                    }

                    if (subtitleMenuOpen) {
                        renderSubtitleMenu();
                    }
                });

                hlsPlayer.on(Hls.Events.SUBTITLE_TRACKS_UPDATED,
                    function (event, data) {
                        if (!playerOpen || playerEngine !== "hls") return;

                        registerHlsSubtitleTracks(
                            data && data.subtitleTracks
                                ? data.subtitleTracks
                                : []
                        );

                        setTimeout(function () {
                            if (!playerOpen || !hlsPlayer) return;

                            var caption =
                                selectedSubtitleIndex >= 0
                                    ? playerCaptions[selectedSubtitleIndex]
                                    : null;

                            hlsPlayer.subtitleTrack =
                                caption && caption.isHlsTrack
                                    ? caption.hlsTrackId
                                    : -1;
                        }, 0);
                    }
                );

                hlsPlayer.on(Hls.Events.CUES_PARSED, function (event, data) {
                    if (
                        !playerOpen ||
                        playerEngine !== "hls" ||
                        !data ||
                        data.type !== "subtitles" ||
                        !data.cues
                    ) {
                        return;
                    }

                    var trackId = -1;

                    if (data.track === "default") {
                        for (var i = 0; i < playerCaptions.length; i++) {
                            if (
                                playerCaptions[i].isHlsTrack &&
                                playerCaptions[i].default
                            ) {
                                trackId = i;
                                break;
                            }
                        }
                    } else {
                        var match = String(data.track).match(/^subtitles?(\d+)$/i);

                        if (match) {
                            var hlsTrackId = parseInt(match[1], 10);

                            for (var j = 0; j < playerCaptions.length; j++) {
                                if (
                                    playerCaptions[j].isHlsTrack &&
                                    playerCaptions[j].hlsTrackId === hlsTrackId
                                ) {
                                    trackId = j;
                                    break;
                                }
                            }
                        }
                    }

                    if (trackId < 0) return;

                    var subtitleData = playerSubtitleData[trackId];

                    if (!subtitleData) return;

                    for (var k = 0; k < data.cues.length; k++) {
                        var cue = data.cues[k];

                        if (!cue || !cue.text) continue;

                        subtitleData.cues.push({
                            start: cue.startTime,
                            end: cue.endTime,
                            text: cue.text
                        });
                    }

                    subtitleData.cues.sort(function (a, b) {
                        return a.start - b.start;
                    });

                    if (!subtitleOverlayTimer) {
                        subtitleOverlayTimer = setInterval(function () {
                            if (!playerOpen || playerEngine !== "hls") return;

                            updateSubtitleOverlay(
                                getPlayerCurrentTime() / 1000
                            );
                        }, 200);
                    }

                    updateSubtitleOverlay(
                        getPlayerCurrentTime() / 1000
                    );
                });

                hlsPlayer.on(Hls.Events.MEDIA_ATTACHED, function () {
                    hlsPlayer.loadSource(url);
                });

                hlsPlayer.on(Hls.Events.MANIFEST_PARSED, function () {
                    var selectedLevel = playerHlsLevel;

                    if (playerHlsResolution) {
                        var dimensions = playerHlsResolution.split("x");
                        var targetWidth = parseInt(dimensions[0], 10);
                        var targetHeight = parseInt(dimensions[1], 10);

                        for (var i = 0; i < hlsPlayer.levels.length; i++) {
                            var level = hlsPlayer.levels[i];

                            if (
                                level.width === targetWidth &&
                                level.height === targetHeight
                            ) {
                                selectedLevel = i;
                                break;
                            }
                        }
                    }

                    if (
                        selectedLevel >= 0 &&
                        selectedLevel < hlsPlayer.levels.length
                    ) {
                        hlsPlayer.currentLevel = selectedLevel;
                    } else {
                        hlsPlayer.currentLevel = -1;
                    }
                    playerStatus.textContent = "استریم دریافت شد؛ شروع پخش...";
                    beginPlayback();
                });

                hlsPlayer.on(Hls.Events.ERROR, function (event, data) {
                    if (!data.fatal) return;

                    if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
                        playerStatus.textContent = "خطای ارتباط با استریم؛ تلاش مجدد...";

                        try {
                            hlsPlayer.startLoad();
                        } catch (e) { }

                        return;
                    }

                    if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
                        playerStatus.textContent = "خطای رمزگشایی ویدئو؛ تلاش برای بازیابی...";

                        try {
                            hlsPlayer.recoverMediaError();
                        } catch (e) {
                            playerPlaying = false;
                            playerStatus.textContent = "این استریم با دستگاه سازگار نیست.";
                        }

                        return;
                    }

                    playerPlaying = false;
                    playerPaused = false;
                    playerStatus.textContent =
                        "خطای غیرقابل بازیابی HLS: " + data.details;

                    updatePlayerControls();
                });

                playerStatus.textContent = "در حال دریافت ...";
                hlsPlayer.attachMedia(video);

            } catch (e) {
                playerPlaying = false;
                playerStatus.textContent = "راه‌اندازی HLS ناموفق بود.";

                console.log("[Bisnor HLS] Start error:", e.message);
            }

            return;
        }

        video.src = url;
        playerStatus.textContent = "در حال بارگذاری ویدئو...";
        video.load();

        if (video.readyState >= 2) {
            beginPlayback();
        } else {
            video.onloadeddata = beginPlayback;
        }
    }

    function startPlayerPlayback(startPosition) {
        if (!playerSourceUrl) return;

        var video = getActiveVideo();
        var cleanUrl = playerSourceUrl.split("?")[0]
            .split("#")[0]
            .toLowerCase();

        var isHls = /\.m3u8$/i.test(cleanUrl);
        var isMp4 = /\.mp4$/i.test(cleanUrl) || /\/trailer\/[a-z0-9_-]+$/i.test(cleanUrl);
        var isMkv = /\.mkv$/i.test(cleanUrl);

        if (isHls) {
            if (window.Hls && Hls.isSupported()) {
                startBrowserPlayback(playerSourceUrl, startPosition, "hls");
                return;
            }

            if (video && video.canPlayType("application/vnd.apple.mpegurl")) {
                startBrowserPlayback(playerSourceUrl, startPosition, "html5");
                return;
            }

            if (window.webapis && webapis.avplay) {
                startAvPlayback(startPosition);
                return;
            }

            document.getElementById("player-status").textContent =
                "هیچ موتور سازگاری برای HLS موجود نیست.";

            return;
        }

        if (isMp4) {
            if (video && video.canPlayType("video/mp4")) {
                startBrowserPlayback(playerSourceUrl, startPosition, "html5");
                return;
            }

            if (window.webapis && webapis.avplay) {
                startAvPlayback(startPosition);
                return;
            }

            document.getElementById("player-status").textContent =
                "MP4 در این دستگاه پشتیبانی نمی‌شود.";

            return;
        }

        if (isMkv) {
            if (video && video.canPlayType("video/x-matroska")) {
                startBrowserPlayback(playerSourceUrl, startPosition, "html5");
                return;
            }

            if (window.webapis && webapis.avplay) {
                startAvPlayback(startPosition);
                return;
            }

            document.getElementById("player-status").textContent =
                "برای پخش MKV به موتور سازگار یا تبدیل سمت سرور نیاز است.";

            return;
        }

        if (window.webapis && webapis.avplay) {
            startAvPlayback(startPosition);
            return;
        }

        if (video && video.canPlayType("video/mp4")) {
            startBrowserPlayback(playerSourceUrl, startPosition, "html5");
            return;
        }

        document.getElementById("player-status").textContent =
            "فرمت این فایل در دستگاه پشتیبانی نمی‌شود.";
    }

    function updatePlayerSeekbar(currentTime) {
        try {
            var duration = getPlayerDuration();

            if (!duration || duration <= 0) return;

            if (seekHoldTimer) {
                currentTime = seekTargetTime;
            }

            currentTime = Math.max(0, Math.min(duration, currentTime));

            var progress = (currentTime / duration) * 100;

            document.getElementById("player-seekbar-progress").style.width =
                progress + "%";

            document.getElementById("player-current-time").textContent =
                formatPlayerTime(currentTime);

            document.getElementById("player-duration").textContent =
                formatPlayerTime(duration);
        } catch (e) {
            console.log("[Bisnor TV] Seekbar error:", e.message);
        }
    }

    function startSeekHold(forward) {
        if (!playerOpen || !playerPlaying) return;

        var direction = forward ? 1 : -1;

        if (seekHoldTimer) {
            if (seekHoldDirection === direction) return;
            stopSeekHold();
        }

        try {
            if (playerFooterTimer) {
                clearTimeout(playerFooterTimer);
                playerFooterTimer = null;
            }

            var footer = document.querySelector(".player-footer");
            var header = document.querySelector(".player-header");

            if (footer) footer.classList.remove("hidden");
            if (header) header.classList.remove("hidden");

            seekHoldDirection = direction;
            seekHoldDuration = getPlayerDuration();
            seekTargetTime = getPlayerCurrentTime();

            if (seekTargetTime < 0) seekTargetTime = 0;

            seekTargetTime += direction * 20000;

            seekHoldTimer = setInterval(function () {
                if (!playerOpen) {
                    stopSeekHold();
                    return;
                }

                seekTargetTime += direction * 20000;

                var duration = getPlayerDuration() || seekHoldDuration;

                if (duration > 0) {
                    seekHoldDuration = duration;
                    seekTargetTime = Math.max(
                        0,
                        Math.min(duration, seekTargetTime)
                    );

                    updatePlayerSeekbar(seekTargetTime);
                } else {
                    document.getElementById("player-current-time").textContent =
                        formatPlayerTime(seekTargetTime);
                }
            }, 350);

            updatePlayerSeekbar(seekTargetTime);

        } catch (e) {
            stopSeekHold();
            console.log("[Bisnor TV] Seek hold error:", e.message);
        }
    }

    function stopSeekHold() {
        if (!seekHoldTimer) return;

        clearInterval(seekHoldTimer);
        seekHoldTimer = null;

        var target = seekTargetTime;
        seekHoldDirection = 0;

        if (playerPlaying) {
            var duration = getPlayerDuration();

            if (duration > 0) {
                target = Math.max(0, Math.min(duration, target));
            }

            seekPlayerTo(target);
        }

        seekHoldDuration = 0;
        showPlayerFooter();
    }
    function updateSelection() {
        if (lastFocusedCard) {
            lastFocusedCard.classList.remove("active");
            lastFocusedCard = null;
        }

        var config = ROWS[selectedRow];
        var container = document.getElementById(config.listId);
        var items = dataByRow[config.key] || [];

        var moreButton = container
            ? container.querySelector(".more-row-link")
            : null;

        if (moreButton) {
            moreButton.classList.toggle(
                "active",
                !heroSelected &&
                config.key !== "recent" &&
                selected === items.length
            );
        }

        if (!heroSelected && selected < items.length) {
            var card = container.querySelector(
                '.card[data-index="' + selected + '"]'
            );

            if (card) {
                card.classList.add("active");

                var deleteButton = card.querySelector(".recent-delete-button");

                if (deleteButton) {
                    deleteButton.classList.toggle(
                        "focused",
                        config.key === "recent" && recentDeleteFocused
                    );
                }

                lastFocusedCard = card;

                var cardRect = card.getBoundingClientRect();
                var containerRect = container.getBoundingClientRect();
                var edgeSpace = container.clientWidth * 0.05;

                var safeLeft = containerRect.left + edgeSpace;
                var safeRight = containerRect.right - edgeSpace;

                if (cardRect.left < safeLeft) {
                    container.scrollLeft += cardRect.left - safeLeft;
                } else if (cardRect.right > safeRight) {
                    container.scrollLeft += cardRect.right - safeRight;
                }
            }
        } else if (
            !heroSelected &&
            moreButton &&
            selected === items.length
        ) {
            var buttonRect = moreButton.getBoundingClientRect();
            var listRect = container.getBoundingClientRect();
            var edgeSpace = container.clientWidth * 0.05;

            if (buttonRect.left < listRect.left + edgeSpace) {
                container.scrollLeft +=
                    buttonRect.left - (listRect.left + edgeSpace);
            } else if (buttonRect.right > listRect.right - edgeSpace) {
                container.scrollLeft +=
                    buttonRect.right - (listRect.right - edgeSpace);
            }
        }

        if (
            !detailOpen &&
            config.key === "movies" &&
            selected < items.length &&
            currentMedia()
        ) {
            activeMedia = currentMedia();
        }

        heroOpen.classList.toggle(
            "active",
            heroSelected && heroActionSelected === 0
        );

        searchOpenButton.classList.toggle(
            "active",
            heroSelected && heroActionSelected === 1
        );
    }

    function selectNearestInRow(targetRow) {
        var targetList = dataByRow[ROWS[targetRow].key];

        if (!targetList || !targetList.length) {
            return false;
        }

        var oldList = currentList();
        var ratio = oldList.length > 1
            ? Math.min(1, selected / (oldList.length - 1))
            : 0;

        selectedRow = targetRow;

        selected = Math.round(ratio * Math.max(0, targetList.length - 1));

        updateSelection();

        var section = document.getElementById(ROWS[targetRow].sectionId);
        var app = document.getElementById("app");

        var appRect = app.getBoundingClientRect();
        var sectionRect = section.getBoundingClientRect();

        app.scrollTop += sectionRect.top - appRect.top - 15;

        return true;
    }


    function playSeriesEpisode(seasonIndex, qualityIndex, episodeIndex, resumePosition) {
        var season = seriesSeasons[seasonIndex];
        var quality = season && season.qualities[qualityIndex];
        var episode = quality && quality.episodes[episodeIndex];

        if (!season || !quality || !episode) {
            alert("اطلاعات قسمت انتخاب‌شده معتبر نیست.");
            return;
        }

        if (!digiMoviezSessionId) {
            alert("نشست ورود معتبر نیست.");
            return;
        }

        selectedSeasonIndex = seasonIndex;
        selectedQualityIndex = qualityIndex;
        selectedEpisodeIndex = episodeIndex;

        activeMedia.lastSeasonTitle = season.title;
        activeMedia.lastQualityTitle = quality.title;
        activeMedia.lastEpisodeTitle = episode.title;
        activeMedia.lastEpisodeIndex = episodeIndex;

        updateSeriesFocus();

        var statusElement = document.getElementById("status");
        if (statusElement) {
            statusElement.textContent = "در حال دریافت لینک پخش قسمت...";
        }

        var url = "http://138.124.53.174/digimoviez-session/play" +
            "?post_id=" + encodeURIComponent(activeMedia.id) +
            "&season_key=" + encodeURIComponent(quality.seasonKey) +
            "&episode=" + encodeURIComponent(episodeIndex + 1) +
            "&quality_index=" + encodeURIComponent(quality.qualityIndex);

        var xhr = new XMLHttpRequest();

        xhr.open("GET", url, true);
        xhr.setRequestHeader("X-Session-ID", digiMoviezSessionId);
        xhr.setRequestHeader("Accept", "application/json");
        xhr.timeout = 35000;

        xhr.onload = function () {
            if (statusElement) statusElement.textContent = "";

            var response;

            try {
                response = JSON.parse(xhr.responseText);
            } catch (e) {
                alert("پاسخ لینک پخش معتبر نیست.");
                return;
            }

            if (xhr.status < 200 || xhr.status >= 300 ||
                !response || response.success !== true) {
                alert(
                    response && response.error
                        ? response.error
                        : "دریافت لینک پخش ناموفق بود."
                );
                return;
            }

            var rawSources = response.sources || [];
            var sources = [];

            for (var i = 0; i < rawSources.length; i++) {
                var rawSource = rawSources[i];
                var sourceUrl = rawSource.url || rawSource.file || "";

                if (!sourceUrl) continue;

                sources.push({
                    url: sourceUrl,
                    label: rawSource.label || rawSource.quality || quality.title,
                    quality: rawSource.quality || rawSource.label || quality.title
                });
            }

            if (!sources.length) {
                alert("لینک قابل پخش برای این قسمت پیدا نشد.");
                return;
            }

            var episodeMedia = {
                title: activeMedia.title + " - " + (response.title || episode.title),
                sources: sources,
                captions: response.captions || []
            };

            playMedia(episodeMedia, true, null, resumePosition || 0);
        };

        xhr.onerror = function () {
            if (statusElement) statusElement.textContent = "";
            alert("ارتباط با سرویس پخش برقرار نشد.");
        };

        xhr.ontimeout = function () {
            if (statusElement) statusElement.textContent = "";
            alert("مهلت دریافت لینک پخش تمام شد.");
        };

        xhr.send();
    }


    function loadSeriesSeasons(media) {
        seriesSeasons = [];
        selectedSeasonIndex = 0;
        selectedQualityIndex = 0;
        selectedEpisodeIndex = 0;

        seasonList.innerHTML = "";
        qualityList.innerHTML = "";
        episodeList.innerHTML = "";

        seriesSelector.style.display = "block";
        seasonList.textContent = "در حال دریافت فصل‌ها...";
        qualityList.textContent = "ابتدا یک فصل انتخاب کنید.";
        episodeList.textContent = "ابتدا کیفیت را انتخاب کنید.";

        if (!digiMoviezSessionId) {
            seasonList.textContent = "نشست ورود معتبر نیست.";
            return;
        }

        var xhr = new XMLHttpRequest();
        var url = "http://138.124.53.174/digimoviez-session/series?post_id=" +
            encodeURIComponent(media.id);

        xhr.open("GET", url, true);
        xhr.setRequestHeader("X-Session-ID", digiMoviezSessionId);
        xhr.setRequestHeader("Accept", "application/json");
        xhr.timeout = 30000;

        xhr.onload = function () {
            if (!detailOpen || activeMedia !== media) return;

            var response;

            try {
                response = JSON.parse(xhr.responseText);
            } catch (e) {
                seasonList.textContent = "پاسخ فصل‌ها معتبر نیست.";
                return;
            }

            if (xhr.status < 200 || xhr.status >= 300 ||
                !response || response.success !== true) {
                seasonList.textContent =
                    response && response.error
                        ? response.error
                        : "دریافت فصل‌ها ناموفق بود.";
                return;
            }

            var rawSeasons = response.seasons || [];
            var grouped = {};

            for (var i = 0; i < rawSeasons.length; i++) {
                var rawSeason = rawSeasons[i];
                var seasonKey = String(rawSeason.season_key);
                var seasonTitle = rawSeason.label || rawSeason.name || "فصل";
                var groupKey = seasonKey + "|" + seasonTitle;

                if (!grouped[groupKey]) {
                    grouped[groupKey] = {
                        title: seasonTitle,
                        seasonKey: Number(rawSeason.season_key),
                        qualities: []
                    };
                }

                var qualityIndex = grouped[groupKey].qualities.length;
                var rawEpisodes = rawSeason.items || [];
                var episodes = [];

                for (var j = 0; j < rawEpisodes.length; j++) {
                    episodes.push({
                        title: rawEpisodes[j].title || "قسمت " + (j + 1),
                        playable: rawEpisodes[j].playable === true
                    });
                }

                grouped[groupKey].qualities.push({
                    title: rawSeason.quality || "کیفیت پیش‌فرض",
                    seasonKey: Number(rawSeason.season_key),
                    qualityIndex: qualityIndex,
                    episodes: episodes
                });
            }

            for (var key in grouped) {
                if (grouped.hasOwnProperty(key)) {
                    seriesSeasons.push(grouped[key]);
                }
            }

            if (!seriesSeasons.length) {
                seasonList.textContent = "فصلی برای این سریال پیدا نشد.";
                return;
            }

            seasonList.innerHTML = "";

            for (var k = 0; k < seriesSeasons.length; k++) {
                (function (index) {
                    var element = document.createElement("div");
                    element.className = "selector-item";
                    element.textContent = seriesSeasons[index].title;

                    element.addEventListener("click", function () {
                        detailFocusArea = "seasons";
                        selectSeriesSeason(index);
                    });

                    seasonList.appendChild(element);
                })(k);
            }

            selectSeriesSeason(0);
            selectSeriesQuality(0);

            detailFocusArea = "seasons";
            updateSeriesFocus();

            console.log("[DigiMoviez] Loaded seasons:", seriesSeasons.length);
        };

        xhr.onerror = function () {
            if (detailOpen && activeMedia === media) {
                seasonList.textContent = "ارتباط با سرویس فصل‌ها برقرار نشد.";
            }
        };

        xhr.ontimeout = function () {
            if (detailOpen && activeMedia === media) {
                seasonList.textContent = "مهلت دریافت فصل‌ها تمام شد.";
            }
        };

        xhr.send();
    }


    function selectSeriesSeason(index) {
        if (index < 0 || index >= seriesSeasons.length) return;

        selectedSeasonIndex = index;
        selectedQualityIndex = 0;
        selectedEpisodeIndex = 0;

        var seasonItems = seasonList.querySelectorAll(".selector-item");

        for (var i = 0; i < seasonItems.length; i++) {
            seasonItems[i].classList.toggle("active", i === index);
        }

        var qualities = seriesSeasons[index].qualities || [];

        qualityList.innerHTML = "";
        episodeList.innerHTML = "";

        if (!qualities.length) {
            qualityList.textContent = "کیفیتی برای این فصل موجود نیست.";
            episodeList.textContent = "قسمتی برای این فصل موجود نیست.";
            updateSeriesFocus();
            return;
        }

        for (var j = 0; j < qualities.length; j++) {
            (function (qualityIndex) {
                var item = document.createElement("div");

                item.className = "selector-item";
                item.textContent = qualities[qualityIndex].title;

                item.addEventListener("click", function () {
                    detailFocusArea = "qualities";
                    selectSeriesQuality(qualityIndex);
                });

                qualityList.appendChild(item);
            })(j);
        }

        episodeList.textContent = "ابتدا کیفیت را انتخاب کنید.";

        updateSeriesFocus();
    }

    function selectSeriesQuality(index) {
        if (!seriesSeasons[selectedSeasonIndex]) return;

        var qualities = seriesSeasons[selectedSeasonIndex].qualities || [];

        if (index < 0 || index >= qualities.length) return;

        selectedQualityIndex = index;
        selectedEpisodeIndex = 0;

        var qualityItems = qualityList.querySelectorAll(".selector-item");

        for (var i = 0; i < qualityItems.length; i++) {
            qualityItems[i].classList.toggle("active", i === index);
        }

        var episodes = qualities[index].episodes || [];

        episodeList.innerHTML = "";

        if (!episodes.length) {
            episodeList.textContent = "قسمتی برای این کیفیت موجود نیست.";
            updateSeriesFocus();
            return;
        }

        for (var j = 0; j < episodes.length; j++) {
            (function (episodeIndex) {
                var item = document.createElement("div");

                item.className = "selector-item";
                item.textContent = "قسمت " + (episodeIndex + 1);

                item.addEventListener("click", function () {
                    selectedEpisodeIndex = episodeIndex;
                    detailFocusArea = "episodes";
                    updateSeriesFocus();
                });

                episodeList.appendChild(item);
            })(j);
        }

        updateSeriesFocus();
    }

    function updateSeriesFocus() {
        var seasonItems = seasonList.querySelectorAll(".selector-item");
        var qualityItems = qualityList.querySelectorAll(".selector-item");
        var episodeItems = episodeList.querySelectorAll(".selector-item");

        for (var i = 0; i < seasonItems.length; i++) {
            seasonItems[i].classList.toggle(
                "focused",
                detailFocusArea === "seasons" && i === selectedSeasonIndex
            );
        }

        for (var j = 0; j < qualityItems.length; j++) {
            qualityItems[j].classList.toggle(
                "focused",
                detailFocusArea === "qualities" && j === selectedQualityIndex
            );
        }

        for (var k = 0; k < episodeItems.length; k++) {
            var episodeTitle = (
                seriesSeasons[selectedSeasonIndex] &&
                seriesSeasons[selectedSeasonIndex].qualities[selectedQualityIndex] &&
                seriesSeasons[selectedSeasonIndex].qualities[selectedQualityIndex].episodes[k]
            );

            var isLastWatched = false;

            if (activeMedia && episodeTitle) {
                if (activeMedia.lastEpisodeTitle) {
                    isLastWatched = episodeTitle.title === activeMedia.lastEpisodeTitle;
                } else if (activeMedia.lastEpisodeIndex !== undefined) {
                    isLastWatched = k === Number(activeMedia.lastEpisodeIndex);
                }
            }

            episodeItems[k].classList.toggle("active", isLastWatched);
            episodeItems[k].classList.toggle(
                "focused",
                detailFocusArea === "episodes" && k === selectedEpisodeIndex
            );
        }

        updateDetailsSelection();
    }

    function getMovieQualityLabel(source) {
        if (!source) return "کیفیت نامشخص";

        if (source.fromPage && source.label) {
            return String(source.label);
        }

        if (source.display_label) {
            return String(source.display_label);
        }

        var values = [
            source.quality,
            source.resolution,
            source.name,
            source.title,
            source.label
        ];

        var qualityRegex = /(2160|1440|1080|720|576|540|480|360)/i;

        for (var i = 0; i < values.length; i++) {
            if (values[i] === undefined || values[i] === null) continue;

            var match = String(values[i]).match(qualityRegex);

            if (match) {
                return match[1] + "p";
            }
        }

        if (source.url) {
            var urlMatch = String(source.url).match(
                /(?:^|[^0-9])(2160|1440|1080|720|576|540|480|360)\s*p?(?:[^0-9]|$)/i
            );

            if (urlMatch) {
                return urlMatch[1] + "p";
            }
        }

        return "کیفیت نامشخص";
    }

    function extractMovieSources(detail) {
        var result = [];

        function addSource(raw, type) {
            if (!raw) return;

            if (Object.prototype.toString.call(raw) === "[object Array]") {
                for (var i = 0; i < raw.length; i++) {
                    addSource(raw[i], type);
                }
                return;
            }

            if (typeof raw === "string") {
                if (/^https?:\/\//i.test(raw)) {
                    result.push({
                        url: raw,
                        label: type === "hls" ? "HLS" : "آنلاین",
                        quality: type === "hls" ? "HLS" : ""
                    });
                }
                return;
            }

            if (typeof raw !== "object") return;

            var sourceUrl = firstValue(
                raw,
                ["url", "file", "src", "link", "video_url", "stream_url"],
                ""
            );

            if (sourceUrl && typeof sourceUrl === "string") {
                result.push({
                    url: sourceUrl,
                    label: valueText(firstValue(
                        raw,
                        ["label", "quality", "resolution", "name", "title"],
                        type === "hls" ? "HLS" : "آنلاین"
                    )),
                    quality: valueText(firstValue(
                        raw,
                        ["quality", "resolution", "label"],
                        type === "hls" ? "HLS" : ""
                    ))
                });
                return;
            }

            var nestedKeys = [
                "sources",
                "items",
                "urls",
                "qualities",
                "links",
                "data"
            ];

            for (var k = 0; k < nestedKeys.length; k++) {
                if (raw[nestedKeys[k]] !== undefined) {
                    addSource(raw[nestedKeys[k]], type);
                }
            }
        }

        addSource(detail.movie_online_urls, "online");
        addSource(detail.hls_online_urls, "hls");

        var unique = [];
        var seen = {};

        for (var i = 0; i < result.length; i++) {
            var source = result[i];

            if (!source.url || seen[source.url]) continue;

            seen[source.url] = true;
            unique.push(source);
        }

        return unique;
    }

    function loadSeriesTrailer(media) {
        if (!digiMoviezSessionId) return;

        DigiMoviezAPI.getMovieDetail(
            digiMoviezSessionId,
            media.id,
            function (error, detail) {
                if (!detailOpen || activeMedia !== media) return;

                if (error) {
                    console.log("[DigiMoviez Series Detail]", error.message);
                    setDetailTrailer(media);
                    return;
                }

                console.log("[DigiMoviez Series Detail]", detail);
                setDetailTrailer(media);
            }
        );
    }

    function setDetailTrailer(media) {
        media.trailerUrl = "";

        if (!digiMoviezSessionId) {
            continueButton.textContent = "ادامه تماشا";
            continueButton.disabled = false;
            continueButton.style.opacity = "1";
            continueButton.style.display =
                Number(media.position) > 0 ? "inline-flex" : "none";
            updateDetailsSelection();
            return;
        }

        continueButton.textContent = "در حال آماده‌سازی تریلر...";
        continueButton.disabled = true;
        continueButton.style.opacity = "0.5";
        continueButton.style.display = "none";

        DigiMoviezAPI.getTrailerStreamUrl(
            digiMoviezSessionId,
            media.id,
            function (error, streamUrl) {
                if (!detailOpen || activeMedia !== media) return;

                if (error) {
                    console.log("[TRAILER PARSE ERROR]", error.message);

                    media.trailerUrl = "";
                    continueButton.textContent = "ادامه تماشا";
                    continueButton.disabled = false;
                    continueButton.style.opacity = "1";
                    continueButton.style.display =
                        Number(media.position) > 0 ? "inline-flex" : "none";

                    updateDetailsSelection();
                    return;
                }

                media.trailerUrl = streamUrl;
                continueButton.textContent = "مشاهده تریلر";
                continueButton.disabled = false;
                continueButton.style.opacity = "1";
                continueButton.style.display = "inline-flex";

                console.log("[TRAILER PARSE READY]", streamUrl);
                updateDetailsSelection();
            }
        );
    }

    function loadMovieDetails(media) {
        movieSources = [];
        selectedMovieQualityIndex = 0;

        movieQualityList.innerHTML = "";
        movieQualitySelector.style.display = "block";
        movieQualityList.textContent = "در حال دریافت کیفیت‌های فیلم...";

        if (media.loadTrailerOnDetails !== false) {
            continueButton.disabled = true;
            continueButton.style.opacity = "0.5";
        }

        if (!digiMoviezSessionId) {
            movieQualityList.textContent = "نشست ورود معتبر نیست.";
            return;
        }

        DigiMoviezAPI.getMovieDetail(
            digiMoviezSessionId,
            media.id,
            function (error, detail) {
                if (!detailOpen || activeMedia !== media) return;

                if (error) {
                    movieQualityList.textContent =
                        "دریافت اطلاعات فیلم ناموفق بود.";

                    console.log("[DigiMoviez Movie Detail]", error.message);
                    return;
                }

                if (media.loadTrailerOnDetails !== false) {
                    setDetailTrailer(media);
                }

                media.sources = extractMovieSources(detail);
                var playQualities = detail.play_qualities || [];

                for (var i = 0; i < playQualities.length; i++) {
                    var quality = playQualities[i];

                    media.sources.push({
                        label: quality.label || quality.quality || "پخش آنلاین",
                        quality: quality.quality || quality.label || "",
                        resolution: quality.resolution || "",
                        hls_level: quality.hls_level,
                        url: quality.url || "",
                        playable: quality.playable !== false,
                        fromPage: false
                    });
                }
                var pageQualities = detail.qualities || [];

                for (var i = 0; i < pageQualities.length; i++) {
                    var quality = pageQualities[i];

                    media.sources.push({
                        label: quality.label || quality.quality || "کیفیت نامشخص",
                        quality: quality.quality || quality.label || "",
                        resolution: quality.resolution || "",
                        url: quality.url || quality.download_url || "",
                        fromPage: true,
                        playable: !!(quality.url || quality.download_url)
                    });
                }

                media.needSubscription = detail.need_subscription === true;

                if (detail.movie_info) {
                    media.description = valueText(firstValue(
                        detail.movie_info,
                        ["short_description", "description"],
                        media.description
                    ));
                }

                if (!media.sources.length) {
                    movieQualityList.textContent =
                        media.needSubscription
                            ? "برای پخش این فیلم لینک قابل دسترس نیست؛ وضعیت اشتراک باید بررسی شود."
                            : "لینک پخش برای این فیلم موجود نیست.";

                    detailDescription.textContent =
                        media.description || "توضیحات این عنوان موجود نیست.";

                    detailFocusArea = "buttons";
                    updateDetailsSelection();

                    console.log(
                        "[DigiMoviez] No movie sources. Subscription:",
                        media.needSubscription
                    );

                    return;
                }

                loadMovieQualities(media);

                detailDescription.textContent =
                    media.description || "توضیحات این عنوان موجود نیست.";

                console.log(
                    "[DigiMoviez] Movie sources loaded:",
                    media.sources.length
                );
            }
        );
    }

    function loadMovieQualities(media) {
        movieSources = [];
        selectedMovieQualityIndex = 0;

        movieQualityList.innerHTML = "";
        movieQualitySelector.style.display = "block";

        if (!media || !media.sources || !media.sources.length) {
            movieQualityList.textContent = "کیفیتی برای این فیلم موجود نیست.";
            detailFocusArea = "buttons";
            return;
        }

        for (var i = 0; i < media.sources.length; i++) {
            var source = media.sources[i];

            if (
                source &&
                (
                    source.url ||
                    (source.fromPage && source.label)
                )
            ) {
                movieSources.push(source);
            }
        }

        if (!movieSources.length) {
            movieQualityList.textContent = "لینک پخش برای این فیلم موجود نیست.";
            detailFocusArea = "buttons";
            return;
        }

        for (var k = 0; k < movieSources.length; k++) {
            (function (index) {
                var item = document.createElement("div");

                item.className = "selector-item";
                item.textContent = getMovieQualityLabel(movieSources[index]);

                item.addEventListener("click", function () {
                    selectedMovieQualityIndex = index;
                    detailFocusArea = "movie-qualities";
                    updateMovieQualityFocus();
                });

                movieQualityList.appendChild(item);
            })(k);
        }
        if (media.lastQualityLabel) {
            if (Number(media.position) > 0 && media.lastQualityLabel) {
                for (var q = 0; q < movieSources.length; q++) {
                    if (getMovieQualityLabel(movieSources[q]) === media.lastQualityLabel) {
                        selectedMovieQualityIndex = q;
                        break;
                    }
                }
            }
        }

        var resumeSource = movieSources[selectedMovieQualityIndex];

        continueButton.disabled = !(
            Number(media.position) > 0 &&
            resumeSource &&
            resumeSource.url &&
            !!resumeSource.url
        );

        continueButton.style.opacity =
            continueButton.disabled ? "0.5" : "1";

        if (Number(media.position) > 0 && !continueButton.disabled) {
            detailFocusArea = "buttons";
            detailButtonSelected = 0;
        } else {
            detailFocusArea = "movie-qualities";
        }

        updateMovieQualityFocus();
    }

    function updateMovieQualityFocus() {
        var items = movieQualityList.querySelectorAll(".selector-item");

        for (var i = 0; i < items.length; i++) {
            items[i].classList.toggle("active", i === selectedMovieQualityIndex);

            items[i].classList.toggle(
                "focused",
                detailFocusArea === "movie-qualities" &&
                i === selectedMovieQualityIndex,
            );
        }

        updateDetailsSelection();
    }

    function mergeRecentPlayback(media) {
        if (!media) return media;

        var items = loadRecentMedia();
        var type = media.type === "serie" ? "serie" : "movie";
        var mediaId = String(media.id || "");
        var mediaTitle = String(media.title || "");

        for (var i = 0; i < items.length; i++) {
            var item = items[i];

            if (item.type !== type) continue;

            var sameId = mediaId &&
                String(item.id || "") === mediaId;

            var sameTitle = mediaTitle &&
                String(item.title || "") === mediaTitle;

            if (!sameId && !sameTitle) continue;

            var merged = {};

            for (var key in media) {
                if (media.hasOwnProperty(key)) {
                    merged[key] = media[key];
                }
            }

            merged.position = Number(item.position) || 0;
            merged.duration = Number(item.duration) || 0;
            merged.lastQualityLabel = item.lastQualityLabel || "";
            merged.lastSeasonTitle = item.lastSeasonTitle || "";
            merged.lastQualityTitle = item.lastQualityTitle || "";
            merged.lastEpisodeTitle = item.lastEpisodeTitle || "";
            merged.lastEpisodeIndex = Number(item.lastEpisodeIndex) || 0;

            return merged;
        }

        return media;
    }

    function openDetails(media, loadTrailer) {
        media = media || currentMedia();
        console.log("[SEARCH DETAIL DEBUG]", {
            id: media.id,
            type: media.type,
            title: media.title,
            media: media
        });
        if (!media) return;
        media = mergeRecentPlayback(media);
        activeMedia = media;
        detailOpen = true;

        media.loadTrailerOnDetails = loadTrailer !== false;
        var hasSavedProgress = Number(media.position) > 0;
        continueButton.textContent = "ادامه تماشا";
        continueButton.style.display =
            hasSavedProgress ? "inline-flex" : "none";

        continueButton.disabled = false;
        continueButton.style.opacity = "1";

        detailButtonSelected = 0;
        detailFocusArea = "buttons";

        detailTitle.textContent = media.title;

        detailDescription.textContent =
            media.description || "توضیحات این عنوان موجود نیست.";

        detailYear.textContent = media.year || "سال نامشخص";
        detailGenre.textContent = media.genre || "ژانر نامشخص";

        detailRating.textContent =
            media.imdb > 0 ? "★ IMDb " + media.imdb.toFixed(1) : "IMDb نامشخص";

        detailLabel.textContent =
            media.type === "serie" ? "جزئیات سریال" : "جزئیات فیلم";

        details.style.display = "block";

        var poster = getImage(media.image || media.cover || media.backdrop);
        var backdrop = getImage(media.backdrop || media.cover || media.image);

        detailPoster.style.backgroundImage = poster
            ? "url('" + poster.replace(/'/g, "%27") + "')"
            : "linear-gradient(145deg,#34394b,#171a24)";

        detailBackdrop.style.backgroundImage = backdrop
            ? "url('" + backdrop.replace(/'/g, "%27") + "')"
            : "none";

        if (media.type === "serie") {
            movieQualitySelector.style.display = "none";
            movieSources = [];
            seriesSelector.style.display = "block";

            if (media.loadTrailerOnDetails) {
                loadSeriesTrailer(media);
            }

            loadSeriesSeasons(media);
        } else {
            seriesSelector.style.display = "none";
            seriesSeasons = [];

            loadMovieDetails(media);
        }

        updateDetailsSelection();
    }

    function closeDetails() {
        detailOpen = false;
        details.style.display = "none";

        if (returnToSearch) {
            returnToSearch = false;

            document.getElementById("app").style.display = "none";
            searchScreen.style.display = "block";

            searchOpen = true;
            searchFocusArea = "results";

            searchInput.blur();
            updateSearchSelection();

            return;
        }

        if (returnToMore) {
            returnToMore = false;

            moreOpen = true;
            moreScreen.style.display = "block";

            document.getElementById("app").style.display = "none";

            updateMoreSelection();

            if (moreRendered < moreItems.length) {
                renderMoreBatch();
            } else if (moreHasMore) {
                loadMorePage();
            }

            return;
        }

        updateSelection();
    }

    var playerFooterTimer = null;

    function showPlayerFooter() {
        var footer = document.querySelector(".player-footer");
        var header = document.querySelector(".player-header");

        if (!footer || !header || !playerOpen) return;

        footer.classList.remove("hidden");
        header.classList.remove("hidden");

        if (playerFooterTimer) {
            clearTimeout(playerFooterTimer);
            playerFooterTimer = null;
        }

        if (playerPaused || playerControlsFocus) return;

        playerFooterTimer = setTimeout(function () {
            if (playerOpen && playerPlaying && !playerControlsFocus) {
                footer.classList.add("hidden");
                header.classList.add("hidden");
            }

            playerFooterTimer = null;
        }, 5000);
    }

    function hidePlayerFooter() {
        var footer = document.querySelector(".player-footer");
        var header = document.querySelector(".player-header");

        if (footer) footer.classList.add("hidden");
        if (header) header.classList.add("hidden");

        if (playerFooterTimer) {
            clearTimeout(playerFooterTimer);
            playerFooterTimer = null;
        }
    }

    function startAvPlayback(startPosition) {
        if (!playerOpen || !playerSourceUrl) return;

        var playerScreen = document.getElementById("player-screen");
        var playerStatus = document.getElementById("player-status");

        if (!window.webapis || !webapis.avplay) {
            playerStatus.textContent = "AVPlay در این دستگاه در دسترس نیست.";
            return;
        }

        try {
            destroyBrowserPlayer();
            stopAvPlayback();

            playerEngine = "avplay";

            var avPlayerElement = document.getElementById("av-player");

            if (!avPlayerElement) {
                avPlayerElement = document.createElement("object");
                avPlayerElement.id = "av-player";
                avPlayerElement.type = "application/avplayer";
                avPlayerElement.className = "av-player-surface";

                playerScreen.insertBefore(
                    avPlayerElement,
                    playerScreen.firstChild
                );
            }

            var screenWidth = document.documentElement.clientWidth;
            var ratio = 1920 / screenWidth;

            avPlayerElement.style.position = "absolute";
            avPlayerElement.style.left = "0";
            avPlayerElement.style.top = "0";
            avPlayerElement.style.width = "100vw";
            avPlayerElement.style.height = "100vh";
            avPlayerElement.style.zIndex = "1";
            avPlayerElement.style.display = "block";

            webapis.avplay.open(playerSourceUrl);

            webapis.avplay.setDisplayRect(
                0,
                0,
                Math.round(screenWidth * ratio),
                Math.round(document.documentElement.clientHeight * ratio)
            );

            webapis.avplay.setDisplayMethod("PLAYER_DISPLAY_MODE_LETTER_BOX");

            webapis.avplay.setListener({
                onbufferingstart: function () {
                    playerStatus.textContent = "در حال بارگذاری...";
                },

                onbufferingprogress: function (percent) {
                    playerStatus.textContent = percent + "%";
                },


                onsubtitlechange: function (duration, text, type, attributes) {
                    if (playerEngine !== "avplay" || !playerOpen) return;

                    var caption = playerCaptions[selectedSubtitleIndex];

                    if (!caption || !caption.isAvplayTrack) return;

                    var overlay = document.getElementById("player-subtitle-overlay");

                    if (!overlay) return;

                    if (avplaySubtitleHideTimer) {
                        clearTimeout(avplaySubtitleHideTimer);
                        avplaySubtitleHideTimer = null;
                    }

                    // AVPlay subtitle type 0 is text; type 1 is image.
                    if (String(type) !== "0") {
                        overlay.textContent = "";
                        overlay.style.display = "none";

                        console.log("[Bisnor AVPlay] Unsupported subtitle type:", type);
                        return;
                    }

                    var subtitleText = String(text || "")
                        .replace(/<[^>]*>/g, "")
                        .replace(/\r/g, "")
                        .trim();

                    if (!subtitleText) {
                        overlay.textContent = "";
                        overlay.style.display = "none";
                        return;
                    }

                    var language = String(
                        caption.lang || caption.label || ""
                    ).toLowerCase();

                    overlay.style.direction =
                        /^(fa|fas|per|pe|fa-ir)/.test(language)
                            ? "rtl"
                            : "ltr";

                    overlay.textContent = subtitleText;
                    overlay.style.display = "block";

                    var hideAfter = parseInt(duration, 10);

                    if (!isFinite(hideAfter) || hideAfter <= 0) {
                        hideAfter = 4000;
                    }

                    avplaySubtitleHideTimer = setTimeout(function () {
                        overlay.textContent = "";
                        overlay.style.display = "none";
                        avplaySubtitleHideTimer = null;
                    }, hideAfter);

                    console.log("[Bisnor AVPlay] Subtitle:", subtitleText);
                },


                onbufferingcomplete: function () {
                    playerStatus.textContent = "";
                },

                oncurrentplaytime: function (currentTime) {
                    updateSubtitleOverlay(currentTime / 1000);
                    if (currentTime > 0 && !seekHoldTimer) {
                        playerStatus.textContent = "";
                        updatePlayerSeekbar(currentTime);

                        if (currentTime - lastProgressSavedTime >= 5000) {
                            lastProgressSavedTime = currentTime;

                            var duration = 0;

                            try {
                                duration = webapis.avplay.getDuration() || 0;
                            } catch (e) { }

                            savePlaybackProgress(currentTime, duration);
                        }
                    }
                },

                onstreamcompleted: function () {
                    var duration = 0;

                    try {
                        duration = webapis.avplay.getDuration() || 0;
                    } catch (e) { }

                    savePlaybackProgress(0, duration);
                    closePlayer();
                },

                onerror: function (error) {
                    playerPlaying = false;
                    playerStatus.textContent = "خطا در پخش ویدئو: " + error;

                    console.log("[Bisnor TV] AVPlay error:", error);
                    updatePlayerControls();
                }
            });

            playerStatus.textContent = "در حال آماده‌سازی پخش...";

            webapis.avplay.prepareAsync(
                function () {
                    try {
                        if (!playerOpen) {
                            stopAvPlayback();
                            return;
                        }

                        webapis.avplay.play();
                        registerAvPlaySubtitleTracks();
                        playerPlaying = true;
                        playerPaused = false;

                        if (startPosition > 0) {
                            webapis.avplay.seekTo(
                                startPosition,
                                function () {
                                    console.log("[Bisnor TV] Resume seek completed");
                                },
                                function (error) {
                                    console.log("[Bisnor TV] Resume seek error:", error);
                                }
                            );
                        }

                        playerStatus.textContent = "";

                        updatePlayerControls();
                        showPlayerFooter();

                    } catch (e) {
                        playerPlaying = false;
                        playerStatus.textContent = "خطا در شروع پخش.";

                        updatePlayerControls();

                        console.log("[Bisnor TV] Play error:", e.message);
                    }
                },

                function (error) {
                    playerPlaying = false;
                    playerStatus.textContent = "آماده‌سازی ویدئو ناموفق بود.";

                    updatePlayerControls();

                    console.log("[Bisnor TV] Prepare error:", error);
                }
            );

        } catch (e) {
            playerPlaying = false;
            playerStatus.textContent = "خطا در راه‌اندازی پخش.";

            updatePlayerControls();

            console.log("[Bisnor TV] Player error:", e.message);
        }
    }



    function handlePlayerRemote(event) {
        if (!playerOpen) return;

        var key = event.key || "";
        var code = event.keyCode || event.which || 0;

        var isLeft = key === "ArrowLeft" || code === 37;
        var isRight = key === "ArrowRight" || code === 39;
        var isUp = key === "ArrowUp" || code === 38;
        var isDown = key === "ArrowDown" || code === 40;

        var isOK =
            key === "Enter" ||
            key === "Accept" ||
            key === "Select" ||
            code === 13 ||
            code === 23;

        var isBack =
            key === "Escape" ||
            key === "Back" ||
            key === "Backspace" ||
            code === 10009 ||
            code === 461 ||
            code === 27 ||
            code === 8;


        if (subtitleMenuOpen) {
            event.preventDefault();
            event.stopImmediatePropagation();

            if (isUp || isDown) {
                if (playerAudioTracks.length) {
                    subtitleMenuSection =
                        subtitleMenuSection === "subtitles"
                            ? "audio"
                            : "subtitles";
                }

                renderSubtitleMenu();
                return;
            }

            if (isLeft || isRight) {
                var direction = isLeft ? 1 : -1;

                if (subtitleMenuSection === "audio") {
                    cycleAudioTrack(direction);
                } else {
                    cycleSubtitleTrack(direction);
                }

                return;
            }

            if (isOK || isBack) {
                closeSubtitleMenu();
                return;
            }

            return;
        }


        if (isUp) {
            event.preventDefault();
            event.stopImmediatePropagation();

            var footer = document.querySelector(".player-footer");
            var seekbarVisible =
                footer && !footer.classList.contains("hidden");

            if (!seekbarVisible) {
                showPlayerFooter();
                return;
            }

            if (playerCaptions.length || playerAudioTracks.length) {
                openSubtitleMenu();
                return;
            }

            showPlayerFooter();
            return;
        }

        if (isBack) {
            event.preventDefault();
            event.stopImmediatePropagation();
            closePlayer();
            return;
        }

        if (isDown) {
            event.preventDefault();
            event.stopImmediatePropagation();
            showPlayerFooter();
            return;
        }

        if (isOK) {
            event.preventDefault();
            event.stopImmediatePropagation();

            if (playerPlaying) {
                pausePlayer();
            } else if (playerPaused) {
                resumePlayer();
            }

            return;
        }

        if (isLeft || isRight) {
            event.preventDefault();
            event.stopImmediatePropagation();

            if (playerPlaying) {
                startSeekHold(isRight);
            }

            return;
        }

        event.preventDefault();
        event.stopImmediatePropagation();
    }



    function updatePlayerControls() {
        playerControlsFocus = false;
        playerControlIndex = 0;
    }

    function resumePlayer() {
        if (!playerOpen || !playerPaused || !playerSourceUrl) return;

        try {
            if (playerEngine === "avplay") {
                webapis.avplay.play();
            } else {
                var video = getActiveVideo();
                var result = video.play();

                if (result && typeof result.catch === "function") {
                    result.catch(function (error) {
                        console.log("[Bisnor Player] Resume error:", error.message);
                    });
                }
            }

            playerPaused = false;
            playerPlaying = true;

            document.getElementById("player-status").textContent = "";

            updatePlayerControls();
            showPlayerFooter();

            console.log("[Bisnor Player] Playback resumed:", playerEngine);

        } catch (e) {
            console.log("[Bisnor Player] Resume error:", e.message);
        }
    }

    function activateDetailButton() {
        if (activeMedia && activeMedia.trailerUrl) {
            playMedia(
                activeMedia,
                false,
                {
                    url: activeMedia.trailerUrl,
                    label: "تریلر",
                    quality: "",
                    display_label: "تریلر",
                    playable: true
                },
                0,
                true
            );
            return;
        }

        continueWatching();
    }

    function pausePlayer() {
        if (!playerOpen || !playerPlaying) return;

        try {
            if (seekHoldTimer) {
                stopSeekHold();
            }

            playerPausedPosition = getPlayerCurrentTime();
            playerSavedDuration = getPlayerDuration();

            if (playerEngine === "avplay") {
                webapis.avplay.pause();
            } else {
                getActiveVideo().pause();
            }

            playerPlaying = false;
            playerPaused = true;

            document.getElementById("player-status").textContent = "";

            document.getElementById("player-current-time").textContent =
                formatPlayerTime(playerPausedPosition);

            document.getElementById("player-duration").textContent =
                formatPlayerTime(playerSavedDuration);

            if (playerSavedDuration > 0) {
                document.getElementById("player-seekbar-progress").style.width =
                    (playerPausedPosition / playerSavedDuration * 100) + "%";
            }

            updatePlayerControls();
            showPlayerFooter();

            console.log("[Bisnor Player] Playback paused:", playerEngine);

        } catch (e) {
            console.log("[Bisnor Player] Pause error:", e.message);
        }
    }


    function playMedia(media, useFirstSource, sourceOverride, resumePosition, isTrailer) {
        if (!media || (!sourceOverride && (!media.sources || !media.sources.length))) {
            alert("لینک پخش برای این عنوان موجود نیست.");
            return;
        }

        resetPlayerSubtitles();

        playerCaptions = (media.captions || []).filter(
            function (caption) {
                return caption && caption.file;
            }
        );

        selectedSubtitleIndex = -1;

        for (var captionIndex = 0; captionIndex < playerCaptions.length; captionIndex++) {
            if (playerCaptions[captionIndex].default === true) {
                selectedSubtitleIndex = captionIndex;
                break;
            }
        }

        if (
            selectedSubtitleIndex < 0 &&
            playerCaptions.length
        ) {
            selectedSubtitleIndex = 0;
        }

        updateSubtitleButton();

        var selectedSource = sourceOverride || null;
        var selectedQuality = -1;

        if (!selectedSource) {
            for (var i = 0; i < media.sources.length; i++) {
                var source = media.sources[i];

                if (!source || !source.url) continue;

                if (useFirstSource) {
                    if (!selectedSource) selectedSource = source;
                    continue;
                }

                var qualityLabel = getMovieQualityLabel(source);
                var qualityMatch = qualityLabel.match(/\d+/);
                var quality = qualityMatch ? parseInt(qualityMatch[0], 10) : 0;

                if (!selectedSource || quality > selectedQuality) {
                    selectedQuality = quality;
                    selectedSource = source;
                }
            }
        }

        if (!selectedSource || !selectedSource.url) {
            alert("کیفیت قابل پخش پیدا نشد.");
            return;
        }

        currentPlaybackMedia = isTrailer ? null : (activeMedia || media);
        lastProgressSavedTime = 0;

        if (!isTrailer) {
            rememberRecentMedia(currentPlaybackMedia);
        }

        var playerScreen = document.getElementById("player-screen");
        var playerTitle = document.getElementById("player-title");
        var playerQuality = document.getElementById("player-quality");
        var playerStatus = document.getElementById("player-status");

        playerScreen.style.display = "block";

        playerTitle.textContent = isTrailer
            ? media.title + " - تریلر"
            : media.title;
        playerQuality.textContent = getMovieQualityLabel(selectedSource);

        playerStatus.textContent = "در حال اتصال به سرور پخش...";

        document.getElementById("player-seekbar-progress").style.width = "0%";
        document.getElementById("player-current-time").textContent = "00:00";
        document.getElementById("player-duration").textContent = "00:00";

        playerOpen = true;
        playerPlaying = false;
        playerPaused = false;
        playerEngine = "";
        playerSourceUrl = selectedSource.url;
        playerHlsLevel = Number(selectedSource.hls_level);
        playerHlsResolution = selectedSource.resolution || "";
        playerPausedPosition = 0;
        playerSavedDuration = 0;
        playerControlsFocus = false;
        playerControlIndex = 0;

        savePlaybackProgress(resumePosition || 0, 0);

        showPlayerFooter();
        updatePlayerControls();

        startPlayerPlayback(resumePosition || 0);
        loadPlayerCaptions();
    }

    function closePlayer() {
        try {
            var currentTime = getPlayerCurrentTime();
            var duration = getPlayerDuration();

            if (currentTime > 0) {
                savePlaybackProgress(currentTime, duration);
            }
        } catch (e) {
            console.log("[Bisnor Player] Progress save error:", e.message);
        }

        playerOpen = false;
        playerPlaying = false;
        playerPaused = false;

        if (seekHoldTimer) {
            clearInterval(seekHoldTimer);
            seekHoldTimer = null;
        }

        destroyBrowserPlayer();
        stopAvPlayback();
        resetPlayerSubtitles();
        hidePlayerFooter();

        var playerScreen = document.getElementById("player-screen");

        if (playerScreen) {
            playerScreen.style.display = "none";
        }

        var avElement = document.getElementById("av-player");

        if (avElement) {
            avElement.style.display = "none";
        }

        playerEngine = "";
        playerSourceUrl = "";
        playerPausedPosition = 0;
        playerSavedDuration = 0;
        playerControlsFocus = false;
        playerControlIndex = 0;
        seekHoldDirection = 0;
        seekHoldDuration = 0;
        seekTargetTime = 0;

        updatePlayerControls();
    }

    function moveSearchSelection(direction) {
        var cards = searchResultsContainer.querySelectorAll(".card");
        var currentCard = cards[selectedSearchIndex];

        if (!currentCard) return false;

        var currentRect = currentCard.getBoundingClientRect();
        var currentX = currentRect.left + currentRect.width / 2;
        var currentY = currentRect.top + currentRect.height / 2;

        var bestIndex = -1;
        var bestScore = Infinity;

        for (var i = 0; i < cards.length; i++) {
            if (i === selectedSearchIndex) continue;

            var rect = cards[i].getBoundingClientRect();
            var x = rect.left + rect.width / 2;
            var y = rect.top + rect.height / 2;

            var dx = x - currentX;
            var dy = y - currentY;
            var primary = 0;
            var secondary = 0;

            if (direction === "left") {
                if (dx >= -5) continue;
                primary = Math.abs(dx);
                secondary = Math.abs(dy);
            } else if (direction === "right") {
                if (dx <= 5) continue;
                primary = Math.abs(dx);
                secondary = Math.abs(dy);
            } else if (direction === "up") {
                if (dy >= -5) continue;
                primary = Math.abs(dy);
                secondary = Math.abs(dx);
            } else if (direction === "down") {
                if (dy <= 5) continue;
                primary = Math.abs(dy);
                secondary = Math.abs(dx);
            }

            var score = primary + secondary * 2;

            if (score < bestScore) {
                bestScore = score;
                bestIndex = i;
            }
        }

        if (bestIndex === -1) return false;

        selectedSearchIndex = bestIndex;
        updateSearchSelection();

        return true;
    }

    function handleRemote(event) {
        var key = event.key || "";
        var code = event.keyCode || event.which || 0;

        var isLeft = key === "ArrowLeft" || code === 37;
        var isRight = key === "ArrowRight" || code === 39;
        var isUp = key === "ArrowUp" || code === 38;
        var isDown = key === "ArrowDown" || code === 40;

        var isOK =
            key === "Enter" ||
            key === "Accept" ||
            key === "Select" ||
            code === 13 ||
            code === 23;

        var isBack =
            key === "Escape" ||
            key === "Back" ||
            key === "Backspace" ||
            code === 10009 ||
            code === 461 ||
            code === 27 ||
            code === 8;

        if (searchOpen && code === 65376) {
            searchInput.blur();
            searchMedia(searchInput.value);
            return;
        }
        if (searchOpen) {
            if (isBack) {
                var isBackspace = key === "Backspace" || code === 8;

                if (
                    isBackspace &&
                    searchFocusArea === "input" &&
                    searchInput.value.length > 0
                ) {
                    return;
                }

                event.preventDefault();
                event.stopPropagation();
                closeSearch();
                return;
            }

            if (searchFocusArea === "input") {
                if (isDown && searchResults.length) {
                    searchFocusArea = "results";
                    selectedSearchIndex = 0;
                    updateSearchSelection();

                    event.preventDefault();
                    event.stopPropagation();
                    return;
                }

                if (isOK) {
                    if (document.activeElement !== searchInput) {
                        searchInput.focus();
                    }

                    return;
                }

                return;
            }

            if (searchFocusArea === "results") {
                if (isUp) {
                    var movedUp = moveSearchSelection("up");

                    if (!movedUp) {
                        searchFocusArea = "input";
                        searchInput.focus();
                    }

                    event.preventDefault();
                    event.stopPropagation();
                    return;
                }

                if (isDown) {
                    moveSearchSelection("down");

                    event.preventDefault();
                    event.stopPropagation();
                    return;
                }

                if (isLeft) {
                    moveSearchSelection("left");

                    event.preventDefault();
                    event.stopPropagation();
                    return;
                }

                if (isRight) {
                    moveSearchSelection("right");

                    event.preventDefault();
                    event.stopPropagation();
                    return;
                }

                if (isOK) {
                    openSearchResult(selectedSearchIndex);

                    event.preventDefault();
                    event.stopPropagation();
                    return;
                }

                event.preventDefault();
                event.stopPropagation();
                return;
            }
        }

        if (moreOpen) {
            if (isBack) {
                event.preventDefault();
                event.stopPropagation();

                closeMoreRow();
                return;
            }

            if (isLeft || isRight || isUp || isDown) {
                moveMoreSelection(
                    isLeft ? "left" :
                        isRight ? "right" :
                            isUp ? "up" : "down"
                );

                event.preventDefault();
                event.stopPropagation();
                return;
            }

            if (isOK) {
                event.preventDefault();
                event.stopPropagation();

                openMoreResult(selectedMoreIndex);
                return;
            }

            event.preventDefault();
            event.stopPropagation();
            return;
        }

        if (playerOpen) {
            if (isBack) {
                event.preventDefault();
                event.stopPropagation();
                closePlayer();
                return;
            }

            if (isUp) {
                event.preventDefault();
                event.stopPropagation();
                showPlayerFooter();
                return;
            }

            if (isLeft || isRight) {
                event.preventDefault();
                event.stopPropagation();

                startSeekHold(isRight);
                return;
            }

            return;
        }

        if (detailOpen) {
            if (isBack) {
                event.preventDefault();
                event.stopPropagation();

                if (detailFocusArea === "episodes") {
                    detailFocusArea = "qualities";
                    updateSeriesFocus();
                } else if (detailFocusArea === "qualities") {
                    detailFocusArea = "seasons";
                    updateSeriesFocus();
                } else {
                    closeDetails();
                }

                return;
            }

            var season = seriesSeasons[selectedSeasonIndex];
            var qualities = season ? season.qualities || [] : [];
            var quality = qualities[selectedQualityIndex];
            var episodes = quality ? quality.episodes || [] : [];

            if (detailFocusArea === "movie-qualities") {
                if (isLeft || isRight) {
                    var nextMovieQuality = selectedMovieQualityIndex + (isLeft ? 1 : -1);

                    if (nextMovieQuality >= 0 && nextMovieQuality < movieSources.length) {
                        selectedMovieQualityIndex = nextMovieQuality;
                    }

                    updateMovieQualityFocus();

                    event.preventDefault();
                    event.stopPropagation();
                    return;
                }

                if (isDown) {
                    detailFocusArea = "buttons";
                    detailButtonSelected = 0;

                    updateMovieQualityFocus();

                    event.preventDefault();
                    event.stopPropagation();
                    return;
                }

                if (isOK) {
                    event.preventDefault();
                    event.stopPropagation();

                    var selectedSource = movieSources[selectedMovieQualityIndex];

                    if (selectedSource && selectedSource.url) {
                        playMedia(
                            activeMedia,
                            false,
                            selectedSource
                        );
                    } else {
                        alert("لینک این کیفیت موجود نیست.");
                    }

                    return;
                }

                event.preventDefault();
                event.stopPropagation();
                return;
            }

            if (isOK && detailFocusArea === "episodes") {
                event.preventDefault();
                event.stopPropagation();

                if (!episodes[selectedEpisodeIndex]) {
                    alert("قسمتی انتخاب نشده است.");
                    return;
                }

                playSeriesEpisode(
                    selectedSeasonIndex,
                    selectedQualityIndex,
                    selectedEpisodeIndex,
                    0
                );

                return;
            }

            if (detailFocusArea === "seasons") {
                if (isLeft || isRight) {
                    var nextSeason = selectedSeasonIndex + (isLeft ? 1 : -1);

                    if (nextSeason >= 0 && nextSeason < seriesSeasons.length) {
                        selectedSeasonIndex = nextSeason;
                        updateSeriesFocus();
                    }

                    event.preventDefault();
                    event.stopPropagation();
                    return;
                }

                if (isUp || isDown) {
                    var seasonTarget = moveSelectorGridSelection(
                        seasonList,
                        selectedSeasonIndex,
                        isUp ? "up" : "down",
                    );

                    if (seasonTarget >= 0) {
                        selectedSeasonIndex = seasonTarget;
                        updateSeriesFocus();
                    }

                    event.preventDefault();
                    event.stopPropagation();
                    return;
                }

                if (isOK) {
                    selectSeriesSeason(selectedSeasonIndex);
                    detailFocusArea = "qualities";
                    updateSeriesFocus();

                    event.preventDefault();
                    event.stopPropagation();
                    return;
                }
            }

            if (detailFocusArea === "qualities") {
                if (isLeft || isRight) {
                    var nextQuality = selectedQualityIndex + (isLeft ? 1 : -1);

                    if (nextQuality >= 0 && nextQuality < qualities.length) {
                        selectedQualityIndex = nextQuality;
                        updateSeriesFocus();
                    }

                    event.preventDefault();
                    event.stopPropagation();
                    return;
                }

                if (isUp || isDown) {
                    var qualityTarget = moveSelectorGridSelection(
                        qualityList,
                        selectedQualityIndex,
                        isUp ? "up" : "down",
                    );

                    if (qualityTarget >= 0) {
                        selectedQualityIndex = qualityTarget;
                        updateSeriesFocus();
                    }

                    event.preventDefault();
                    event.stopPropagation();
                    return;
                }

                if (isOK) {
                    selectSeriesQuality(selectedQualityIndex);
                    detailFocusArea = "episodes";
                    updateSeriesFocus();

                    event.preventDefault();
                    event.stopPropagation();
                    return;
                }
            }
            if (detailFocusArea === "episodes") {
                if (isLeft || isRight) {
                    var nextEpisode = selectedEpisodeIndex + (isLeft ? 1 : -1);

                    if (nextEpisode >= 0 && nextEpisode < episodes.length) {
                        selectedEpisodeIndex = nextEpisode;
                    }

                    updateSeriesFocus();

                    event.preventDefault();
                    event.stopPropagation();
                    return;
                }

                if (isUp) {
                    var movedEpisodeUp = moveEpisodeSelection("up");

                    if (!movedEpisodeUp) {
                        detailFocusArea = "qualities";
                        updateSeriesFocus();
                    }

                    event.preventDefault();
                    event.stopPropagation();
                    return;
                }

                if (isDown) {
                    var movedEpisodeDown = moveEpisodeSelection("down");

                    if (!movedEpisodeDown) {
                        detailFocusArea = "buttons";
                        detailButtonSelected = 0;
                        updateSeriesFocus();
                    }

                    event.preventDefault();
                    event.stopPropagation();
                    return;
                }
            }

            if (detailFocusArea === "buttons") {
                var hasContinue = continueButton.style.display !== "none";

                if (isLeft || isRight) {
                    if (hasContinue) {
                        detailButtonSelected = detailButtonSelected === 0 ? 1 : 0;
                        updateDetailsSelection();
                    }

                    event.preventDefault();
                    event.stopPropagation();
                    return;
                }

                if (isUp && activeMedia) {
                    if (activeMedia.type === "serie") {
                        if (episodes.length) {
                            detailFocusArea = "episodes";
                        } else if (qualities.length) {
                            detailFocusArea = "qualities";
                        } else if (seriesSeasons.length) {
                            detailFocusArea = "seasons";
                        }

                        updateSeriesFocus();
                    } else if (movieSources.length) {
                        detailFocusArea = "movie-qualities";
                        updateMovieQualityFocus();
                    }

                    event.preventDefault();
                    event.stopPropagation();
                    return;
                }

                if (isOK) {
                    event.preventDefault();
                    event.stopPropagation();

                    if (hasContinue && detailButtonSelected === 0) {
                        activateDetailButton();
                    } else {
                        closeDetails();
                    }

                    return;
                }
            }

            event.preventDefault();
            event.stopPropagation();
            return;
        }

        if (selectedRow === 0 && ROWS[selectedRow].key === "recent") {
            if (recentDeleteFocused) {
                if (isUp || isBack) {
                    recentDeleteFocused = false;
                    updateSelection();

                    event.preventDefault();
                    event.stopPropagation();
                    return;
                }

                if (isOK) {
                    deleteRecentMedia(selected);

                    event.preventDefault();
                    event.stopPropagation();
                    return;
                }

                if (isLeft || isRight) {
                    var nextRecent = selected + (isLeft ? 1 : -1);

                    if (nextRecent >= 0 && nextRecent < dataByRow.recent.length) {
                        selected = nextRecent;
                        updateSelection();
                    }

                    event.preventDefault();
                    event.stopPropagation();
                    return;
                }

                if (isDown) {
                    recentDeleteFocused = false;
                }
            } else if (isDown && dataByRow.recent.length) {
                recentDeleteFocused = true;
                updateSelection();

                event.preventDefault();
                event.stopPropagation();
                return;
            }
        }

        if (isBack) return;

        if (isLeft || isRight) {
            if (heroSelected) {
                heroActionSelected = heroActionSelected === 0 ? 1 : 0;
                updateSelection();

                event.preventDefault();
                event.stopPropagation();
                return;
            }

            var list = currentList();
            var hasMoreLink = ROWS[selectedRow].key !== "recent";

            var maxSelection = list.length - 1 + (hasMoreLink ? 1 : 0);
            var next = selected + (isLeft ? 1 : -1);

            if (next >= 0 && next <= maxSelection) {
                selected = next;
            }

            event.preventDefault();
            event.stopPropagation();

            updateSelection();
            return;
        }

        if (isUp || isDown) {
            if (isDown && (
                heroSelected ||
                document.activeElement === heroOpen ||
                heroOpen.classList.contains("active")
            )) {
                var firstAvailableRow = -1;

                for (var i = 0; i < ROWS.length; i++) {
                    var rowItems = dataByRow[ROWS[i].key] || [];

                    if (rowItems.length > 0) {
                        firstAvailableRow = i;
                        break;
                    }
                }

                if (firstAvailableRow !== -1) {
                    heroSelected = false;
                    recentDeleteFocused = false;
                    selectedRow = firstAvailableRow;
                    selected = 0;

                    updateSelection();

                    var firstSection = document.getElementById(
                        ROWS[firstAvailableRow].sectionId
                    );

                    var appElement = document.getElementById("app");

                    if (firstSection && appElement) {
                        var appRect = appElement.getBoundingClientRect();
                        var sectionRect = firstSection.getBoundingClientRect();

                        appElement.scrollTop += sectionRect.top - appRect.top - 15;
                    }
                }

                event.preventDefault();
                event.stopPropagation();
                return;
            } else if (
                !heroSelected &&
                isUp &&
                selectedRow === (dataByRow.recent.length ? 0 : 1)
            ) {
                heroSelected = true;
                recentDeleteFocused = false;

                updateSelection();

                document.getElementById("app").scrollTop = 0;
            } else if (!heroSelected) {
                var targetRow = selectedRow + (isDown ? 1 : -1);

                if (targetRow >= 0 && targetRow < ROWS.length) {
                    selectNearestInRow(targetRow);
                }
            }

            event.preventDefault();
            event.stopPropagation();
            return;
        }

        if (isOK) {
            event.preventDefault();
            event.stopPropagation();

            if (heroSelected) {
                if (heroActionSelected === 0) {
                    openDetails(heroMedia);
                } else {
                    openSearch();
                }
            } else if (
                ROWS[selectedRow].key !== "recent" &&
                selected >= currentList().length
            ) {
                openMoreRow(selectedRow);
            } else {
                openDetails(
                    currentMedia(),
                    ROWS[selectedRow].key !== "recent"
                );
            }

            return;
        }
    }

    heroOpen.addEventListener("click", function () {
        openDetails(heroMedia);
    });

    backButton.addEventListener("click", function () {
        closeDetails();
    });

    continueButton.addEventListener("click", function () {
        activateDetailButton();
    });

    document.addEventListener("keydown", handlePlayerRemote, true);

    document.addEventListener("keydown", handleRemote, true);

    document.addEventListener(
        "keyup",
        function (event) {
            if (!playerOpen || !seekHoldTimer) return;

            var key = event.key || "";
            var code = event.keyCode || event.which || 0;

            if (
                key === "ArrowLeft" ||
                key === "ArrowRight" ||
                code === 37 ||
                code === 39
            ) {
                event.preventDefault();
                event.stopPropagation();
                stopSeekHold();
            }
        },
        true,
    );
    document.body.focus();

    var app = document.getElementById("app");
    app.style.display = "none";

    DigiMoviezAuth.requireLogin(function (sessionId) {
        digiMoviezSessionId = sessionId;
        app.style.display = "";

        var subscriptionPanel = document.getElementById("subscription-status-panel");

        if (!subscriptionPanel) {
            subscriptionPanel = document.createElement("div");
            subscriptionPanel.id = "subscription-status-panel";

            subscriptionPanel.style.cssText =
                "position:fixed;top:22px;left:25px;z-index:9000;" +
                "padding:14px 22px;border-radius:12px;" +
                "background:rgba(15,18,30,.94);color:#fff;" +
                "border:1px solid rgba(255,255,255,.15);" +
                "font-family:Vazirmatn,Arial,sans-serif;" +
                "font-size:15px;direction:rtl;";

            document.body.appendChild(subscriptionPanel);
        }

        function checkSubscription(currentSessionId) {
            subscriptionPanel.textContent = "در حال بررسی وضعیت اشتراک...";

            DigiMoviezAPI.getSubscriptionStatus(currentSessionId, function (error, result) {
                if (error) {
                    if (error.status === 401) {
                        console.log("[DigiMoviez Subscription] Session expired. Requesting QR login.");

                        digiMoviezSessionId = "";
                        subscriptionPanel.textContent = "نشست منقضی شده؛ لطفاً دوباره وارد شوید.";

                        DigiMoviezAuth.requireLogin(function (newSessionId) {
                            digiMoviezSessionId = newSessionId;
                            app.style.display = "";
                            checkSubscription(newSessionId);
                        });

                        return;
                    }

                    subscriptionPanel.textContent = "خطا در بررسی وضعیت اشتراک";
                    console.log("[DigiMoviez Subscription]", error.message);
                    return;
                }

                if (result.status === "active") {
                    var expiry = result.subscription && result.subscription.expiry
                        ? result.subscription.expiry
                        : "";

                    subscriptionPanel.textContent =
                        "اشتراک فعال است" + (expiry ? " | " + expiry : "");
                } else if (result.status === "inactive") {
                    subscriptionPanel.textContent = "اشتراک فعالی ندارید";
                } else if (result.status === "not_logged_in") {
                    subscriptionPanel.textContent = "نشست ورود معتبر نیست";
                } else {
                    subscriptionPanel.textContent = "وضعیت اشتراک قابل تشخیص نیست";
                }

                setTimeout(function () {
                    if (subscriptionPanel && subscriptionPanel.parentNode) {
                        subscriptionPanel.parentNode.removeChild(subscriptionPanel);
                    }
                }, 12000);
            });
        }

        checkSubscription(sessionId);
        loadDigiMoviezHome();
    });

    updateSelection();

})();
