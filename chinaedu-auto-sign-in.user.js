// ==UserScript==
// @name         弘成·学起Plus学习助手｜自动签到·视频倍速·静音·自动下一节
// @namespace    https://txfront.chinaedu.net/
// @version      2.1.1
// @description  面向弘成、学起Plus配套学习平台的电脑网页端助手，支持直播自动签到、当前学期课程整理与学习进度展示、视频倍速、强制静音、断点续播及播放结束后自动下一节。
// @tag          弘成
// @tag          弘成教育
// @tag          弘成学习平台
// @tag          弘成学生平台
// @tag          弘成云直播
// @tag          学起Plus
// @tag          学起
// @tag          学习助手
// @tag          自动签到
// @tag          直播签到
// @tag          视频倍速
// @tag          自动播放
// @tag          自动下一节
// @tag          静音播放
// @tag          断点续播
// @tag          学习进度
// @tag          继续教育
// @tag          成人教育
// @tag          网络教育
// @match        https://txfront.chinaedu.net/cedulive/cedulivepcweb/*
// @match        https://tyutstudent.sccchina.net/student/*
// @match        https://rspcourse.chinaedu.net/*/play.html*
// @match        https://lmstyut.sccchina.net/venus/study/*
// @match        https://fjshare.chinaedu.net/course/courseWare.do*
// @match        https://mooc.zhichenghz.com/hcedu/schedule/*
// @run-at       document-start
// @grant        none
// @license      All Rights Reserved
// ==/UserScript==

(() => {
    'use strict';
    if (location.hostname !== 'tyutstudent.sccchina.net') return;
    const endpoint = '/student/student/coursestudy/getlist';
    function matches(url) {
        try { return new URL(url, location.href).pathname === endpoint; } catch { return false; }
    }
    function capture(data) {
        if (!Array.isArray(data?.items)) return;
        window.__chinaeduCourseList = data.items.map(item => ({
            id: String(item.courseVersionID || ''),
            name: item.versionName || item.courseName || '',
            term: item.semesterName,
            currentSemester: item.currentSemester,
            status: item.status,
            completion: item.upToStandard,
            progress: item.coursewareLearningProgress,
            time: item.realCoursewarePlayTime,
            entryUrl: (() => {
                const url = new URL('/student/videolearning.html', location.origin);
                const params = new URLSearchParams({
                    courseVersionId: item.courseVersionID || '',
                    teachplanCourseVersionId: item.teachplanCourseVersionId || '',
                    sign: item.sign || '',
                    userAccountId: item.userAccountId || '',
                    syncPracticePiwik: '1',
                    piwikSiteId: '750',
                    versionName: item.versionName || item.courseName || '',
                });
                url.hash = 'Subpage/StudentVersionVideo?' + params;
                return url.href;
            })(),
        }));
        window.dispatchEvent(new Event('chinaedu-course-list'));
    }
    const originalOpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (...args) {
        const isCourseList = matches(args[1]);
        if (isCourseList) this.addEventListener('load', () => {
            if (this.status < 200 || this.status >= 300) return;
            try { capture(this.responseType === 'json' ? this.response : JSON.parse(this.responseText)); } catch {}
        }, { once: true });
        return originalOpen.apply(this, args);
    };
    const originalFetch = window.fetch;
    window.fetch = function (...args) {
        const result = originalFetch.apply(this, args);
        if (matches(args[0] instanceof Request ? args[0].url : args[0])) {
            result.then(response => {
                if (response.ok) response.clone().json().then(capture).catch(() => {});
            }).catch(() => {});
        }
        return result;
    };
})();
function initializeChinaeduAssistant() {
(() => {
    'use strict';
    if (location.hostname !== 'txfront.chinaedu.net') return;

    const selector = '.sign-in-container .btn-sign-in';
    const clicked = new WeakSet();
    const logPrefix = '[弘成云直播自动签到]';
    const logKey = 'chinaedu-sign-in-diagnostics';
    let entries = [];
    let previousState = '';

    try {
        entries = JSON.parse(sessionStorage.getItem(logKey) || '[]');
        if (!Array.isArray(entries)) entries = [];
    } catch {
        console.warn(logPrefix, '无法读取之前的诊断日志。');
    }

    function log(message, details) {
        const entry = { time: new Date().toISOString(), message, details };
        entries.push(entry);
        entries = entries.slice(-100);
        try {
            sessionStorage.setItem(logKey, JSON.stringify(entries));
        } catch {
            // The console remains available if storage is blocked.
        }
        console.info(logPrefix, JSON.stringify(entry));
    }

    function checkSignIn() {
        const states = [];
        const ready = [];
        for (const button of document.querySelectorAll(selector)) {
            const visible = Boolean(button.getClientRects().length) &&
                getComputedStyle(button).visibility === 'visible';
            const signIn = button.textContent.trim() === '立即签到';
            const success = visible && Boolean(
                button.closest('.sign-in-container').querySelector('.sign-in-success')
            );
            if (!signIn || !visible) {
                clicked.delete(button);
            }

            const disabled = button.matches(':disabled, [aria-disabled="true"]');
            const attempted = clicked.has(button);
            states.push({ signIn, visible, disabled, attempted, success });
            if (signIn && visible && !disabled && !attempted) ready.push(button);
        }

        const snapshot = {
            page: location.hash.split(/[?&]/, 1)[0] === '#/meeting-home' ? '直播间' : '其他页面',
            online: navigator.onLine,
            inFrame: window.top !== window,
            panel: Boolean(document.querySelector('.sign-in-container')),
            listButtons: document.querySelectorAll('.sign-in-container .item-state-not-sign').length,
            buttons: states,
        };
        const state = JSON.stringify(snapshot);
        if (state !== previousState) {
            previousState = state;
            log('页面签到状态变化', snapshot);
        }

        for (const button of ready) {
            clicked.add(button);
            try {
                button.click();
                log('已发出「立即签到」点击');
            } catch (error) {
                log('调用点击时抛出异常', { name: error?.name });
            }
            setTimeout(checkSignIn, 0);
        }
    }

    const observer = new MutationObserver(checkSignIn);
    observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['class', 'style', 'hidden', 'disabled', 'aria-disabled'],
    });
    for (const event of ['hashchange', 'online', 'offline']) {
        window.addEventListener(event, checkSignIn);
    }
    log('脚本已启动', { version: '1.2.1' });
    checkSignIn();
})();

(() => {
    'use strict';
    const learningOrigins = [
        'https://tyutstudent.sccchina.net',
        'https://lmstyut.sccchina.net',
        'https://fjshare.chinaedu.net',
        'https://rspcourse.chinaedu.net',
        'https://mooc.zhichenghz.com',
    ];
    if (!learningOrigins.includes(location.origin)) return;
    let automationJob = null;
    let navigationStarted = false;
    let playbackRequested = false;
    let automationPaused = false;
    const childWindows = new Set();
    const completionSources = new Map();
    function documentCourseId() {
        const params = new URL(location.href).searchParams;
        return (params.get('courseVersionId') || params.get('teachingVersion') || '').split('-')[0];
    }
    function sendUp(message) {
        const target = window.parent !== window ? window.parent : window.opener;
        if (!target) return;
        for (const origin of learningOrigins) target.postMessage(message, origin);
    }
    function continueAutomation() {
        if (automationPaused) {
            for (const frame of document.querySelectorAll('iframe')) {
                const origin = new URL(frame.src || location.href, location.href).origin;
                if (learningOrigins.includes(origin)) frame.contentWindow?.postMessage({ channel: 'chinaedu-learning', type: 'pause' }, origin);
            }
            return;
        }
        if (!automationJob || navigationStarted) return;
        for (const frame of document.querySelectorAll('iframe')) {
            let origin;
            try { origin = new URL(frame.src, location.href).origin; } catch { continue; }
            if (learningOrigins.includes(origin)) {
                frame.contentWindow?.postMessage({ channel: 'chinaedu-learning', type: 'job', job: automationJob }, origin);
            }
        }
        if (location.hostname === 'lmstyut.sccchina.net' && location.pathname.endsWith('/index/study.do')) {
            const heading = document.querySelector('h3')?.textContent.trim();
            if (heading !== automationJob.course) return;
            const entry = document.querySelector('a[onclick*="studyCoursewWare"], a[onclick^="beginStudy(1,"]');
            if (!entry) return;
            navigationStarted = true;
            entry.click();
        }
        if (location.hostname === 'rspcourse.chinaedu.net' && !playbackRequested &&
            document.getElementById('chinaedu-learning-panel')) {
            playbackRequested = true;
            window.dispatchEvent(new Event('chinaedu-automation-ready'));
        }
    }
    window.addEventListener('message', event => {
        if (!learningOrigins.includes(event.origin) || event.data?.channel !== 'chinaedu-learning') return;
        if (event.data.type === 'request') {
            if (automationJob?.courseId && event.data.courseId && event.data.courseId !== automationJob.courseId) return;
            const children = [...document.querySelectorAll('iframe')].map(frame => frame.contentWindow);
            if (!children.includes(event.source) && !childWindows.has(event.source) &&
                !['https://lmstyut.sccchina.net', 'https://mooc.zhichenghz.com'].includes(event.origin)) return;
            if (automationPaused) {
                event.source.postMessage({ channel: 'chinaedu-learning', type: 'pause' }, event.origin);
                return;
            }
            if (automationJob) {
                childWindows.add(event.source);
                event.source.postMessage({ channel: 'chinaedu-learning', type: 'job', job: automationJob }, event.origin);
            }
        }
        if (event.data.type === 'job' && (event.source === window.parent || event.source === window.opener)) {
            const job = event.data.job;
            if (!job || typeof job.course !== 'string' || Date.now() - job.created > 86400000) return;
            if (job.courseId && documentCourseId() && job.courseId !== documentCourseId()) return;
            automationJob = job;
            automationPaused = false;
            continueAutomation();
        }
        if (event.data.type === 'course-ended' && automationJob &&
            event.data.jobId === automationJob.id) {
            const children = [...document.querySelectorAll('iframe')].map(frame => frame.contentWindow);
            if (!children.includes(event.source) && !childWindows.has(event.source)) return;
            completionSources.set(event.data.jobId, { source: event.source, origin: event.origin });
            if (location.hostname === 'tyutstudent.sccchina.net' && window.parent === window && !window.opener) {
                window.dispatchEvent(new CustomEvent('chinaedu-queue-ended', { detail: event.data }));
            } else {
                sendUp(event.data);
            }
        }
        if (event.data.type === 'course-accepted' &&
            (event.source === window.parent || event.source === window.opener)) {
            const child = completionSources.get(event.data.jobId);
            if (child) {
                child.source.postMessage(event.data, child.origin);
                completionSources.delete(event.data.jobId);
            }
            if (location.hostname === 'mooc.zhichenghz.com' && event.data.jobId === automationJob?.id) {
                window.close();
            }
        }
        if (event.data.type === 'pause' && (event.source === window.opener || event.source === window.parent)) {
            automationPaused = true;
            window.dispatchEvent(new Event('chinaedu-pause'));
            for (const frame of document.querySelectorAll('iframe')) {
                const origin = new URL(frame.src || location.href, location.href).origin;
                if (learningOrigins.includes(origin)) frame.contentWindow?.postMessage(event.data, origin);
            }
            for (const child of childWindows) {
                if (!child.closed) for (const origin of learningOrigins) child.postMessage(event.data, origin);
            }
        }
    });
    function requestAutomation() {
        const target = window.parent !== window ? window.parent : window.opener;
        if (!target || automationJob) return;
        for (const origin of learningOrigins) target.postMessage({ channel: 'chinaedu-learning', type: 'request', courseId: documentCourseId() }, origin);
    }
    requestAutomation();
    document.addEventListener('load', continueAutomation, true);
    new MutationObserver(continueAutomation).observe(document.documentElement, { childList: true, subtree: true });

    const lmsVideo = location.hostname === 'lmstyut.sccchina.net' && location.pathname === '/venus/study/activity/video/study.do';
    if (!lmsVideo && !['tyutstudent.sccchina.net', 'rspcourse.chinaedu.net', 'mooc.zhichenghz.com'].includes(location.hostname)) return;
    const mooc = location.hostname === 'mooc.zhichenghz.com';
    const isPlayer = lmsVideo || mooc || location.hostname === 'rspcourse.chinaedu.net';
    const moocModel = () => document.querySelector('#app')?.__vue__;
    const currentResourceId = () => lmsVideo ? new URL(location.href).searchParams.get('courseActivityId') :
        mooc ? moocModel()?.currentVideo?.videoId : window.currResId;
    if (document.getElementById('chinaedu-learning-panel')) return;

    const storageKey = 'chinaedu-learning-settings';
    let settings = { rate: 2, muted: true, autoNext: true };
    try {
        const saved = JSON.parse(localStorage.getItem(storageKey) || '{}');
        settings = {
            rate: [1, 1.25, 1.5, 2].includes(saved.rate) ? saved.rate : 2,
            muted: saved.muted !== false,
            autoNext: saved.autoNext !== false,
        };
    } catch {}
    const host = document.createElement('div');
    host.id = 'chinaedu-learning-panel';
    Object.assign(host.style, { position: 'fixed', right: '16px', top: '16px', zIndex: '2147483647' });
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `
        <style>
        :host{font:14px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#1d1d1f}
        *{box-sizing:border-box}
        .window{width:360px;max-width:calc(100vw - 32px);background:rgba(250,250,252,.96);backdrop-filter:blur(24px);border:1px solid #ffffffcc;border-radius:20px;box-shadow:0 18px 60px #18233a26,0 2px 8px #18233a0d;overflow:hidden}
        .header{display:flex;align-items:center;justify-content:space-between;padding:16px 18px;border-bottom:1px solid #00000008;cursor:grab;touch-action:none;user-select:none}
        .header:active{cursor:grabbing}
        .title{font-weight:600}.body{padding:12px 14px;max-height:calc(100vh - 110px);overflow:auto}
        [hidden]{display:none!important}
        button,select{font:inherit;margin:4px 4px 4px 0;padding:7px 12px;border:0;border-radius:10px;background:#e9e9ee;color:inherit;cursor:pointer}
        button:hover{filter:brightness(.96)}button:focus-visible,input:focus-visible{outline:2px solid #007aff;outline-offset:2px}
        #start{background:#007aff;color:white;font-weight:600;flex:1}input{accent-color:#007aff}
        .actions{display:flex;gap:6px;margin-top:12px}.queue-tools{display:flex;align-items:center;gap:4px;margin:6px 0}
        #selection{margin-left:auto;font-size:12px;color:#6e6e73}
        #status{font-size:12px;color:#6e6e73}#courses{list-style:none;padding:0;margin:8px 0;max-height:310px}
        #courses li{background:#fff;border:1px solid #00000006;border-radius:12px;margin:7px 0;padding:11px 12px}
        #courses label{display:flex;align-items:center;gap:10px;cursor:pointer}#courses small{display:block;color:#86868b;font-size:11px}
        #minimize{margin:0;width:32px;height:32px;border:0;border-radius:6px;background:#edf1f6;color:#202530;cursor:pointer}
        label{display:block}p{margin:8px 0}ul{padding-left:20px;max-height:260px;overflow:auto}
        </style>
        <section class="window" aria-label="课程学习助手">
        <div class="header"><span class="title">课程学习助手</span><button id="minimize" type="button" aria-label="缩小窗口" aria-expanded="true" title="缩小窗口">−</button></div>
        <div class="body" id="body">
        <div id="controls">
        <label>播放速度 <select id="rate"><option value="1">1 倍</option><option value="1.25">1.25 倍</option><option value="1.5">1.5 倍</option><option value="2">2 倍</option></select></label>
        <label><input id="muted" type="checkbox">强制静音</label>
        <label><input id="autoNext" type="checkbox">播放结束后自动下一节</label>
        </div><label id="history-filter"><input id="include-ended" type="checkbox">包含已结束课程</label><div class="queue-tools" id="queue-tools"><button id="select-all">全选</button><button id="invert">反选</button><span id="selection">已选 0 门</span></div>
        <p id="status" role="status">等待课程加载</p><p id="actual-playback" hidden></p><ul id="courses"></ul>
        <div class="actions"><button id="start">开始学习</button><button id="stop">暂停学习</button></div></div></section>`;
    document.documentElement.append(host);
    const status = root.getElementById('status');
    const list = root.getElementById('courses');
    const minimize = root.getElementById('minimize');
    const header = root.querySelector('.header');
    let drag = null;
    function clampPosition(left, top) {
        const rect = host.getBoundingClientRect();
        host.style.right = 'auto';
        host.style.left = Math.max(0, Math.min(left, innerWidth - rect.width)) + 'px';
        host.style.top = Math.max(0, Math.min(top, innerHeight - rect.height)) + 'px';
    }
    header.addEventListener('pointerdown', event => {
        if (event.target.closest('button') || event.button !== 0) return;
        const rect = host.getBoundingClientRect();
        drag = { x: event.clientX - rect.left, y: event.clientY - rect.top };
        header.setPointerCapture(event.pointerId);
        event.preventDefault();
    });
    header.addEventListener('pointermove', event => {
        if (drag) clampPosition(event.clientX - drag.x, event.clientY - drag.y);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
        header.addEventListener(type, () => { drag = null; });
    }
    window.addEventListener('resize', () => {
        const rect = host.getBoundingClientRect();
        clampPosition(rect.left, rect.top);
    });
    minimize.onclick = () => {
        const body = root.getElementById('body');
        body.hidden = !body.hidden;
        const label = body.hidden ? '展开窗口' : '缩小窗口';
        minimize.textContent = body.hidden ? '+' : '−';
        minimize.setAttribute('aria-label', label);
        minimize.setAttribute('aria-expanded', String(!body.hidden));
        minimize.title = label;
        const rect = host.getBoundingClientRect();
        clampPosition(rect.left, rect.top);
    };
    function report(text) {
        status.textContent = text;
        console.info('[弘成课程学习助手]', text);
    }
    function saveSettings() {
        try { localStorage.setItem(storageKey, JSON.stringify(settings)); } catch {}
    }
    for (const key of ['rate', 'muted', 'autoNext']) {
        const input = root.getElementById(key);
        if (key === 'rate') input.value = String(settings.rate);
        else input.checked = settings[key];
        input.addEventListener('change', () => {
            settings[key] = key === 'rate' ? Number(input.value) : input.checked;
            saveSettings();
            if (key === 'autoNext' && !settings.autoNext) cancelNextLesson();
            applyVideo();
        });
    }
    let running = isPlayer;
    let pausedByUser = false;
    let boundVideo = null;
    let activeId = '';
    let switching = false;
    let switchTimer = null;
    let nextLessonTimer = null;
    let pendingNextId = '';
    function cancelNextLesson() {
        clearTimeout(nextLessonTimer);
        nextLessonTimer = null;
        pendingNextId = '';
    }
    const completed = new Set();
    let syncingRate = false;
    let initialVideoResolved = false;
    function enterVideoContent() {
        if (mooc || lmsVideo || initialVideoResolved || pausedByUser || !window.currResId) return;
        const chapters = resources();
        if (!chapters.length || typeof window.refreshAll !== 'function') return;
        initialVideoResolved = true;
        if (chapters.some(chapter => chapter.id === window.currResId)) return;
        const url = new URL(location.href);
        url.searchParams.set('pos', '0');
        history.replaceState(history.state, '', url.href);
        report('正在进入视频学习');
        window.refreshAll(chapters[0].id);
    }
    const watchedFrames = new WeakSet();
    const watchedDocuments = new WeakSet();
    function watchVideoFrame() {
        const frame = document.getElementById('frameVideo');
        if (!frame) return;
        if (!watchedFrames.has(frame)) {
            watchedFrames.add(frame);
            frame.addEventListener('load', () => {
                watchVideoFrame();
                bindVideo();
            });
        }
        try {
            const frameDocument = frame.contentDocument;
            if (frameDocument?.documentElement && !watchedDocuments.has(frameDocument)) {
                watchedDocuments.add(frameDocument);
                new MutationObserver(bindVideo).observe(frameDocument.documentElement, {
                    childList: true, subtree: true,
                });
            }
        } catch {}
    }
    function video() {
        const frame = document.getElementById('frameVideo');
        try { return frame?.contentDocument?.querySelector('video') || document.querySelector('video'); }
        catch { return null; }
    }
    function applyVideo() {
        const media = video();
        if (!media) return;
        if (media.playbackRate !== settings.rate) media.playbackRate = settings.rate;
        if (settings.muted && !media.muted) media.muted = true;
        if (mooc && !syncingRate) {
            const option = [...document.querySelectorAll('.m-popover-rate .item')]
                .find(item => item.textContent.trim() === settings.rate + '倍速');
            if (option && !option.classList.contains('z-sel')) {
                syncingRate = true;
                try { option.click(); } finally { syncingRate = false; }
            }
        }
        const actual = root.getElementById('actual-playback');
        actual.hidden = false;
        actual.textContent = '实际播放 ' + media.playbackRate + ' 倍 · ' +
            (media.muted || media.volume === 0 ? '已静音' : '有声音');
    }
    async function play() {
        const media = video();
        if (!media) return;
        applyVideo();
        if (media.ended) {
            onEnded(media, activeId, true);
            return;
        }
        try {
            await media.play();
            if (media.ended || media.paused) {
                if (media.ended) onEnded(media, activeId, true);
                else report('视频尚未开始播放，等待播放器就绪');
                return;
            }
            report('正在播放，完成状态以平台记录为准');
        } catch (error) {
            if (error?.name === 'AbortError') {
                report('播放器正在切换资源，等待就绪后自动播放');
                return;
            }
            report('自动播放未成功：' + (error?.name || '播放器异常'));
        }
    }
    function resources() {
        if (lmsVideo) return [...document.querySelectorAll('h3[onclick]')].flatMap(element => {
            const match = element.getAttribute('onclick').match(/beginStudy\('\s*1\s*',\s*'([^']+)'/);
            return match ? [{ id: match[1], name: element.textContent.trim(), element }] : [];
        });
        if (mooc) return (moocModel()?.courseList || []).flatMap(chapter =>
            chapter.videos.map(item => ({ ...item, id: item.videoId, name: chapter.name + ' / ' + item.name })));
        const result = [];
        function visit(node) {
            for (const item of node.res || []) if (item.type === 'video') result.push(item);
            for (const child of node.child || []) visit(child);
        }
        if (window.courseInfo) visit(window.courseInfo);
        return result;
    }
    function renderChapters() {
        const chapters = resources();
        list.replaceChildren();
        for (const chapter of chapters) {
            const item = document.createElement('li');
            item.textContent = chapter.name + (chapter.id === currentResourceId() ? ' · 当前' : '') +
                (completed.has(chapter.id) ? ' · 本次已播完' : '');
            if (mooc && chapter.studyProgress) {
                const progress = document.createElement('small');
                progress.textContent = (String(chapter.studyProgress.status) === '1' ? '平台已完成' : '平台未完成') +
                    ' · 播放进度 ' + (chapter.studyProgress.playProcess ?? 0) + '%';
                item.append(progress);
            }
            list.append(item);
        }
        return chapters;
    }
    function onEnded(media, id, playbackObserved) {
        if (!media.ended || !playbackObserved || media !== boundVideo ||
            id !== activeId || id !== currentResourceId() || switching || pendingNextId) return;
        completed.add(id);
        const chapters = renderChapters();
        if (pausedByUser || !settings.autoNext) {
            report('本节播放结束');
            return;
        }
        const index = chapters.findIndex(item => item.id === id);
        const next = chapters[index + 1];
        if (index < 0 || !next) {
            running = false;
            if (index < 0) return report('无法确认当前章节，已停止自动切课');
            report('本课程视频已到末节，5 秒后通知学习队列');
            pendingNextId = id;
            nextLessonTimer = setTimeout(() => {
                cancelNextLesson();
                if (pausedByUser || !settings.autoNext || id !== currentResourceId()) return;
                if (automationJob?.id) {
                    sendUp({ channel: 'chinaedu-learning', type: 'course-ended', jobId: automationJob.id });
                    report('本课程播放结束，已通知学习队列；学时以平台为准');
                } else report('本课程播放结束，请从学习列表启动队列以继续下一门');
            }, 5000);
            return;
        }
        if (!lmsVideo && !mooc && typeof window.refreshAll !== 'function') {
            running = false;
            report('当前课件不支持自动切换，请手动选择下一节');
            return;
        }
        pendingNextId = id;
        report('本节播放结束，5 秒后进入下一节');
        nextLessonTimer = setTimeout(() => {
            pendingNextId = '';
            nextLessonTimer = null;
            if (pausedByUser || !settings.autoNext || media !== boundVideo ||
                id !== currentResourceId() || !media.ended) return;
            switchLesson(next.id);
        }, 5000);
    }
    function switchLesson(nextId) {
        switching = true;
        report('正在载入下一节');
        try {
            if (lmsVideo) {
                resources().find(item => item.id === nextId)?.element.click();
                return;
            } else if (mooc) {
                const model = moocModel();
                const chapterIndex = model.courseList.findIndex(chapter => chapter.videos.some(item => item.videoId === nextId));
                const item = model.courseList[chapterIndex].videos.find(item => item.videoId === nextId);
                model.currentChapter = chapterIndex;
                model.play(item);
            } else {
            const nextUrl = new URL(location.href);
            nextUrl.searchParams.set('pos', '0');
            history.replaceState(history.state, '', nextUrl.href);
            window.refreshAll(nextId);
            }
            switchTimer = setTimeout(() => {
                if (!switching) return;
                running = false;
                switching = false;
                report('下一节加载超时，请检查网络后重新开始');
            }, 20000);
            bindVideo();
        } catch {
            switching = false;
            running = false;
            report('切换下一节失败，请手动选择章节');
        }
    }
    function bindVideo() {
        if (!isPlayer) return;
        enterVideoContent();
        watchVideoFrame();
        const media = video();
        if (!media || media === boundVideo) return;
        cancelNextLesson();
        boundVideo = media;
        if (automationPaused) {
            pausedByUser = true;
            running = false;
            media.pause();
        }
        activeId = currentResourceId();
        switching = false;
        clearTimeout(switchTimer);
        const id = activeId;
        if (mooc && window.player?.$off) {
            const model = moocModel();
            window.player.$off('onPlayEnd', model.onPlayEnd);
            window.player.$on('onPlayEnd', () => {
                if (model.currentVideo?.videoId !== id) return;
                localStorage.removeItem('process_' + id);
                model.playing = false;
                model.doubleCheck = false;
            });
        }
        applyVideo();
        media.addEventListener('volumechange', applyVideo);
        media.addEventListener('ratechange', applyVideo);
        media.addEventListener('loadedmetadata', applyVideo);
        media.addEventListener('playing', applyVideo);
        media.addEventListener('canplay', () => {
            if (running && !pausedByUser && media === boundVideo && media.paused && !media.ended) play();
        }, { once: true });
        let playbackObserved = false;
        media.addEventListener('timeupdate', () => {
            if (!media.paused && !media.seeking && !media.ended) playbackObserved = true;
        });
        media.addEventListener('ended', event => {
            if (event.isTrusted) onEnded(media, id, playbackObserved);
        });
        media.addEventListener('error', () => {
            running = false;
            report('视频加载失败，已停止自动切换');
        });
        renderChapters();
        report('播放器已就绪');
        if (running) play();
    }
    root.getElementById('start').onclick = () => {
        pausedByUser = false;
        running = true;
        bindVideo();
        if (video()) play();
        else report('等待视频播放器，请先选择视频章节');
    };
    window.addEventListener('chinaedu-automation-ready', () => {
        if (!isPlayer || running) return;
        running = true;
        bindVideo();
        if (video()) play();
    });
    root.getElementById('stop').onclick = () => {
        pausedByUser = true;
        running = false;
        cancelNextLesson();
        clearTimeout(switchTimer);
        video()?.pause();
        report('已暂停学习');
    };
    window.addEventListener('chinaedu-pause', () => root.getElementById('stop').click());
    if (isPlayer) {
        root.getElementById('history-filter').hidden = true;
        if (mooc && moocModel()?.tabPosition !== 'video') {
            const tab = [...document.querySelectorAll('[role="tab"]')].find(item => item.textContent.trim() === '视频学习');
            tab?.click();
        }
        function closeCourseIntroduction() {
            const popup = document.getElementById('pop');
            if (!popup?.getClientRects().length || !popup.textContent.includes('共建课程')) return;
            popup.querySelector('.pop_close')?.click();
        }
        new MutationObserver(closeCourseIntroduction).observe(document.body, {
            childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'],
        });
        closeCourseIntroduction();
        root.getElementById('queue-tools').hidden = true;
        document.addEventListener('load', bindVideo, true);
        const observer = new MutationObserver(bindVideo);
        observer.observe(document.body, { childList: true, subtree: true });
        bindVideo();
        continueAutomation();
    } else {
        root.getElementById('controls').hidden = true;
        const selected = new Set();
        let availableCourses = [];
        let queueState = null;
        let runner = null;
        try {
            const saved = JSON.parse(sessionStorage.getItem('chinaedu-queue-state') || 'null');
            if (Array.isArray(saved?.ids) && Number.isInteger(saved.index)) {
                queueState = { ...saved, active: false };
            }
        } catch {}
        function saveQueue() {
            try { sessionStorage.setItem('chinaedu-queue-state', JSON.stringify(queueState)); } catch {}
        }
        function launchQueueCourse() {
            const courseId = queueState.ids[queueState.index];
            const course = window.__chinaeduCourseList?.find(item => item.id === courseId);
            if (!course?.entryUrl || !runner || runner.closed) {
                queueState.active = false;
                saveQueue();
                report('学习窗口已关闭或课程入口缺失，请点击开始学习恢复队列');
                return;
            }
            automationJob = { id: crypto.randomUUID(), courseId: course.id, course: course.name, created: Date.now() };
            automationPaused = false;
            childWindows.add(runner);
            saveQueue();
            runner.location.href = course.entryUrl;
            runner.focus();
            report('队列 ' + (queueState.index + 1) + '/' + queueState.ids.length + ' · ' + course.name);
        }
        window.addEventListener('chinaedu-queue-ended', event => {
            if (!queueState?.active || event.detail.jobId !== automationJob?.id) return;
            const child = completionSources.get(event.detail.jobId);
            if (child) {
                child.source.postMessage({ channel: 'chinaedu-learning', type: 'course-accepted', jobId: event.detail.jobId }, child.origin);
                completionSources.delete(event.detail.jobId);
            }
            automationJob = null;
            queueState.index++;
            if (queueState.index >= queueState.ids.length) {
                queueState.active = false;
                saveQueue();
                report('所选课程已全部播放结束，请核对平台学时');
                return;
            }
            const pendingIndex = queueState.index;
            saveQueue();
            setTimeout(() => {
                if (queueState.active && queueState.index === pendingIndex && !automationJob) launchQueueCourse();
            }, 500);
        });
        function updateSelection() {
            root.getElementById('selection').textContent = '已选 ' + selected.size + ' 门';
        }
        function selectCourses(invert) {
            for (const card of availableCourses) {
                if (!card.button) continue;
                if (invert && selected.has(card.name)) selected.delete(card.name);
                else selected.add(card.name);
            }
            for (const input of list.querySelectorAll('input')) input.checked = selected.has(input.value);
            updateSelection();
        }
        root.getElementById('select-all').onclick = () => selectCourses(false);
        root.getElementById('invert').onclick = () => selectCourses(true);
        root.getElementById('start').onclick = () => {
            const queue = availableCourses.filter(card => selected.has(card.name));
            if (queueState?.active) return report('队列正在运行，请先暂停再调整');
            if (queue.length) queueState = { ids: queue.map(card => card.id), index: 0, active: true };
            else if (queueState && queueState.index < queueState.ids.length) queueState.active = true;
            else return report('请先勾选需要学习的课程');
            runner = window.open('about:blank', 'chinaedu-learning-runner');
            if (!runner) {
                queueState.active = false;
                saveQueue();
                return report('学习窗口被拦截，请允许此站点弹出窗口后重试');
            }
            launchQueueCourse();
        };
        root.getElementById('stop').onclick = () => {
            automationPaused = true;
            for (const child of childWindows) {
                if (!child.closed) for (const origin of learningOrigins) child.postMessage({ channel: 'chinaedu-learning', type: 'pause' }, origin);
            }
            automationJob = null;
            if (queueState) queueState.active = false;
            saveQueue();
            report('队列已暂停，清空勾选后点击开始学习可恢复保存的位置');
        };
        let previous = '';
        function renderCourses() {
            const apiCourses = window.__chinaeduCourseList;
            if (!apiCourses) {
                report('等待平台加载课程接口，请刷新学习页面');
                return;
            }
            const names = [...document.querySelectorAll('.in-c-el-name')]
                .filter(name => name.getClientRects().length > 0);
            const cards = names.map(name => {
                const info = name.closest('.in-c-el-right');
                const card = info?.parentElement;
                return {
                    name: name.textContent.trim(),
                    info,
                    button: info?.querySelector('.videolearning-bt'),
                };
            });
            const includeEnded = root.getElementById('include-ended').checked;
            const currentCourses = apiCourses.filter(course => includeEnded || Number(course.currentSemester) === 1).map(course => ({
                ...course,
                done: course.completion === '已达标',
                button: cards.find(card => card.name === course.name)?.button,
            }));
            const currentTerm = currentCourses[0]?.term || '';
            const signature = JSON.stringify(currentCourses.map(card => [card.id, card.term, card.name, card.completion, card.progress, card.time, Boolean(card.button)]));
            if (signature === previous) return;
            previous = signature;
            availableCourses = currentCourses;
            for (const name of selected) if (!currentCourses.some(card => card.name === name)) selected.delete(name);
            list.replaceChildren();
            for (const card of currentCourses) {
                const item = document.createElement('li');
                const label = document.createElement('label');
                const checkbox = document.createElement('input');
                checkbox.type = 'checkbox';
                checkbox.value = card.name;
                checkbox.checked = selected.has(card.name);
                checkbox.disabled = !card.button;
                checkbox.onchange = () => {
                    if (checkbox.checked) selected.add(card.name);
                    else selected.delete(card.name);
                    updateSelection();
                };
                const text = document.createElement('span');
                text.textContent = card.name;
                const state = document.createElement('small');
                state.textContent = ['第' + card.term + '学期', Number(card.status) === 2 ? '已结束' : '进行中', card.completion || '状态未知', card.progress, card.time ? card.time.trim() + ' 分钟' : ''].filter(Boolean).join(' · ');
                text.append(state);
                label.append(checkbox, text);
                item.append(label);
                list.append(item);
            }
            const done = currentCourses.filter(card => card.done).length;
            updateSelection();
            report(currentCourses.length ? (includeEnded ? '全部学期' : '第' + currentTerm + '学期') + '，共 ' + currentCourses.length + ' 门课程，平台已达标 ' + done + ' 门' : '请进入学习课程列表');
        }
        new MutationObserver(renderCourses).observe(document.body, { childList: true, subtree: true });
        window.addEventListener('hashchange', renderCourses);
        window.addEventListener('chinaedu-course-list', renderCourses);
        root.getElementById('include-ended').onchange = renderCourses;
        renderCourses();
    }
})();

}
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeChinaeduAssistant, { once: true });
} else {
    initializeChinaeduAssistant();
}
