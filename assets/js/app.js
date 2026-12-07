(() => {
    'use strict';

    const LANGUAGES = [
        { code: 'en-US', label: 'English (United States)', short: 'English (US)', promptName: 'English (United States)' },
        { code: 'en-GB', label: 'English (United Kingdom)', short: 'English (UK)', promptName: 'English (United Kingdom)' },
        { code: 'zh-CN', label: 'Chinese Simplified (简体中文)', short: 'Chinese (Simplified)', promptName: 'Simplified Chinese' },
        { code: 'zh-TW', label: 'Chinese Traditional (繁體中文)', short: 'Chinese (Traditional)', promptName: 'Traditional Chinese' },
        { code: 'ms-MY', label: 'Malay (Bahasa Melayu)', short: 'Malay', promptName: 'Malay (Bahasa Melayu)' },
        { code: 'ja-JP', label: 'Japanese (日本語)', short: 'Japanese', promptName: 'Japanese' },
        { code: 'ko-KR', label: 'Korean (한국어)', short: 'Korean', promptName: 'Korean' },
        { code: 'th-TH', label: 'Thai (ไทย)', short: 'Thai', promptName: 'Thai' },
        { code: 'id-ID', label: 'Indonesian (Bahasa Indonesia)', short: 'Indonesian', promptName: 'Indonesian' },
        { code: 'fr-FR', label: 'French (Français)', short: 'French', promptName: 'French' },
        { code: 'es-ES', label: 'Spanish (Español)', short: 'Spanish', promptName: 'Spanish' },
        { code: 'de-DE', label: 'German (Deutsch)', short: 'German', promptName: 'German' },
        { code: 'ar-SA', label: 'Arabic (العربية)', short: 'Arabic', promptName: 'Arabic' },
        { code: 'vi-VN', label: 'Vietnamese (Tiếng Việt)', short: 'Vietnamese', promptName: 'Vietnamese' },
        { code: 'pt-BR', label: 'Portuguese (Português)', short: 'Portuguese', promptName: 'Portuguese' },
    ];

    const ICON_SPEAKER_ON = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
            <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
            <path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>
        </svg>
    `;

    const ICON_SPEAKER_OFF = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
            <line x1="23" y1="9" x2="17" y2="15"></line>
            <line x1="17" y1="9" x2="23" y2="15"></line>
        </svg>
    `;

    const ICON_EYE_OPEN = `
        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
        <circle cx="12" cy="12" r="3"></circle>
    `;

    const ICON_EYE_CLOSED = `
        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"></path>
        <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"></path>
        <line x1="1" y1="1" x2="23" y2="23"></line>
    `;

    const PREFERENCES_STORAGE_KEY = 'voxbridge_preferences_v1';
    const HISTORY_STORAGE_KEY = 'voxbridge_chat_history_v1';
    const MAX_HISTORY_ITEMS = 200;

    const state = {
        langA: 'zh-CN',
        langB: 'en-US',
        direction: 'AtoB', // 'AtoB' | 'BtoA'
        autoSpeak: true,
        isListening: false,
        isSpeaking: false,
        pausedForTts: false,
        recognition: null,
        interimNode: null,
        voices: [],
        messages: [],
        settings: {
            hasKey: false,
            maskedKey: '',
            primaryModel: 'gemini-3.5-flash-lite',
            fallbackModel: 'gemini-3.1-flash-lite',
        },
    };

    const dom = {
        langA: document.getElementById('langA'),
        langB: document.getElementById('langB'),
        btnSwap: document.getElementById('btnSwap'),
        btnDirAtoB: document.getElementById('btnDirAtoB'),
        btnDirBtoA: document.getElementById('btnDirBtoA'),
        labelDirAtoB: document.getElementById('labelDirAtoB'),
        labelDirBtoA: document.getElementById('labelDirBtoA'),
        btnListen: document.getElementById('btnListen'),
        listenLabel: document.getElementById('listenLabel'),
        voiceStatusHint: document.getElementById('voiceStatusHint'),
        liveIndicator: document.getElementById('liveIndicator'),
        activeRouteText: document.getElementById('activeRouteText'),
        activeModelChip: document.getElementById('activeModelChip'),
        apiStatusChip: document.getElementById('apiStatusChip'),
        btnAutoSpeak: document.getElementById('btnAutoSpeak'),
        iconAutoSpeak: document.getElementById('iconAutoSpeak'),
        labelAutoSpeak: document.getElementById('labelAutoSpeak'),
        btnClear: document.getElementById('btnClear'),
        btnSettings: document.getElementById('btnSettings'),
        chatFeed: document.getElementById('chatFeed'),
        welcomePanel: document.getElementById('welcomePanel'),
        composerForm: document.getElementById('composerForm'),
        messageInput: document.getElementById('messageInput'),
        btnSend: document.getElementById('btnSend'),
        settingsModal: document.getElementById('settingsModal'),
        btnCloseModal: document.getElementById('btnCloseModal'),
        settingsForm: document.getElementById('settingsForm'),
        currentKeyMeta: document.getElementById('currentKeyMeta'),
        inputApiKey: document.getElementById('inputApiKey'),
        btnToggleKey: document.getElementById('btnToggleKey'),
        eyeIcon: document.getElementById('eyeIcon'),
        selectPrimaryModel: document.getElementById('selectPrimaryModel'),
        selectFallbackModel: document.getElementById('selectFallbackModel'),
        settingsFeedback: document.getElementById('settingsFeedback'),
        btnTestApi: document.getElementById('btnTestApi'),
        btnSaveSettings: document.getElementById('btnSaveSettings'),
    };

    const SpeechRecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition || null;

    function getLangByCode(code) {
        return LANGUAGES.find((lang) => lang.code === code) || LANGUAGES[0];
    }

    function isValidLangCode(code) {
        return LANGUAGES.some((lang) => lang.code === code);
    }

    function loadPreferences() {
        try {
            const raw = window.localStorage.getItem(PREFERENCES_STORAGE_KEY);
            if (!raw) return;
            const prefs = JSON.parse(raw);
            if (prefs && typeof prefs === 'object') {
                if (isValidLangCode(prefs.langA)) {
                    state.langA = prefs.langA;
                }
                if (isValidLangCode(prefs.langB)) {
                    state.langB = prefs.langB;
                }
                if (prefs.direction === 'AtoB' || prefs.direction === 'BtoA') {
                    state.direction = prefs.direction;
                }
                if (typeof prefs.autoSpeak === 'boolean') {
                    state.autoSpeak = prefs.autoSpeak;
                }
            }
        } catch (_) {
            // Ignore storage access errors (e.g. restricted browsing mode)
        }
    }

    function savePreferences() {
        try {
            window.localStorage.setItem(
                PREFERENCES_STORAGE_KEY,
                JSON.stringify({
                    langA: state.langA,
                    langB: state.langB,
                    direction: state.direction,
                    autoSpeak: state.autoSpeak,
                })
            );
        } catch (_) {
            // Ignore storage access errors
        }
    }

    function saveHistory() {
        try {
            const trimmed = state.messages.slice(-MAX_HISTORY_ITEMS);
            state.messages = trimmed;
            window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(trimmed));
        } catch (_) {
            // Ignore storage quota or access errors
        }
    }

    function clearStoredHistory() {
        state.messages = [];
        try {
            window.localStorage.removeItem(HISTORY_STORAGE_KEY);
        } catch (_) {
            // Ignore storage access errors
        }
    }

    function restoreHistory() {
        try {
            const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
            if (!raw) return;
            const parsed = JSON.parse(raw);
            if (!Array.isArray(parsed) || !parsed.length) return;

            state.messages = [];
            parsed.slice(-MAX_HISTORY_ITEMS).forEach((item) => {
                if (!item || typeof item !== 'object' || typeof item.text !== 'string') return;
                if (item.type === 'input') {
                    const lang = getLangByCode(item.langCode);
                    state.messages.push({ type: 'input', text: item.text, langCode: lang.code });
                    appendInputCard(item.text, lang, false);
                } else if (item.type === 'translation') {
                    const lang = getLangByCode(item.langCode);
                    const metaInfo = {
                        usedFallback: Boolean(item.usedFallback),
                        model: typeof item.model === 'string' ? item.model : '',
                    };
                    state.messages.push({
                        type: 'translation',
                        text: item.text,
                        langCode: lang.code,
                        usedFallback: metaInfo.usedFallback,
                        model: metaInfo.model,
                    });
                    appendTranslationCard(item.text, lang, metaInfo, false);
                }
            });
        } catch (_) {
            // Ignore corrupted or inaccessible storage
        }
    }

    function getActivePair() {
        const langA = getLangByCode(state.langA);
        const langB = getLangByCode(state.langB);
        if (state.direction === 'AtoB') {
            return { source: langA, target: langB };
        }
        return { source: langB, target: langA };
    }

    function populateLanguageSelects() {
        const buildOptions = (selectedCode) =>
            LANGUAGES.map(
                (lang) =>
                    `<option value="${lang.code}" ${lang.code === selectedCode ? 'selected' : ''}>${lang.label}</option>`
            ).join('');

        dom.langA.innerHTML = buildOptions(state.langA);
        dom.langB.innerHTML = buildOptions(state.langB);
    }

    function updateDirectionUI() {
        const langA = getLangByCode(state.langA);
        const langB = getLangByCode(state.langB);

        dom.labelDirAtoB.textContent = `${langA.short} \u2192 ${langB.short}`;
        dom.labelDirBtoA.textContent = `${langB.short} \u2192 ${langA.short}`;

        const isAtoB = state.direction === 'AtoB';
        dom.btnDirAtoB.classList.toggle('is-selected', isAtoB);
        dom.btnDirBtoA.classList.toggle('is-selected', !isAtoB);
        dom.btnDirAtoB.setAttribute('aria-pressed', String(isAtoB));
        dom.btnDirBtoA.setAttribute('aria-pressed', String(!isAtoB));

        const { source, target } = getActivePair();
        dom.activeRouteText.textContent = `${source.short} \u2192 ${target.short}`;
        dom.messageInput.placeholder = `Type in ${source.short} to translate...`;
    }

    function updateAutoSpeakUI() {
        dom.btnAutoSpeak.classList.toggle('is-active', state.autoSpeak);
        dom.btnAutoSpeak.classList.toggle('is-muted', !state.autoSpeak);
        dom.btnAutoSpeak.setAttribute('aria-pressed', String(state.autoSpeak));
        dom.iconAutoSpeak.innerHTML = state.autoSpeak ? ICON_SPEAKER_ON : ICON_SPEAKER_OFF;
        dom.labelAutoSpeak.textContent = state.autoSpeak ? 'Auto Speak' : 'Muted';
        dom.btnAutoSpeak.title = state.autoSpeak
            ? 'Auto Speak: ON (click to mute)'
            : 'Auto Speak: OFF (click to enable)';
    }

    function updateListeningUI() {
        dom.btnListen.classList.toggle('is-listening', state.isListening);
        dom.btnListen.setAttribute('aria-pressed', String(state.isListening));
        dom.listenLabel.textContent = state.isListening ? 'Listening...' : 'Start Listening';
        dom.liveIndicator.classList.toggle('is-live', state.isListening);

        if (state.isListening) {
            const { source } = getActivePair();
            dom.voiceStatusHint.textContent = `Listening in ${source.short} — speak naturally`;
        } else {
            dom.voiceStatusHint.textContent = 'Live voice recognition & instant translation';
        }
    }

    function updateSettingsBadgeUI() {
        dom.activeModelChip.textContent = state.settings.primaryModel;
        if (state.settings.hasKey) {
            dom.apiStatusChip.textContent = 'API Ready';
            dom.apiStatusChip.classList.remove('is-missing');
            dom.apiStatusChip.classList.add('is-ready');
            dom.currentKeyMeta.textContent = `Current key: ${state.settings.maskedKey}`;
        } else {
            dom.apiStatusChip.textContent = 'Set API Key';
            dom.apiStatusChip.classList.remove('is-ready');
            dom.apiStatusChip.classList.add('is-missing');
            dom.currentKeyMeta.textContent = 'Current key: Not configured';
        }
    }

    function scrollToBottom() {
        dom.chatFeed.scrollTop = dom.chatFeed.scrollHeight;
    }

    function hideWelcomeIfVisible() {
        if (dom.welcomePanel && !dom.welcomePanel.hidden) {
            dom.welcomePanel.hidden = true;
        }
    }

    function appendNoticeCard(message, type = 'notice') {
        hideWelcomeIfVisible();
        const row = document.createElement('div');
        row.className = 'msg-row is-notice';

        const card = document.createElement('div');
        card.className = `msg-card ${type === 'error' ? 'error-card' : 'notice-card'}`;

        const meta = document.createElement('div');
        meta.className = 'msg-meta';
        const tag = document.createElement('span');
        tag.className = 'msg-tag';
        tag.textContent = type === 'error' ? 'ERROR' : 'NOTICE';
        meta.appendChild(tag);

        const body = document.createElement('div');
        body.className = 'msg-body';
        body.textContent = message;

        card.append(meta, body);
        row.appendChild(card);
        dom.chatFeed.appendChild(row);
        scrollToBottom();
    }

    function appendInputCard(text, sourceLang, persist = true) {
        hideWelcomeIfVisible();
        if (persist) {
            state.messages.push({
                type: 'input',
                text,
                langCode: sourceLang.code,
            });
            saveHistory();
        }
        const row = document.createElement('div');
        row.className = 'msg-row is-input';

        const card = document.createElement('div');
        card.className = 'msg-card input-card';

        const meta = document.createElement('div');
        meta.className = 'msg-meta';

        const tag = document.createElement('span');
        tag.className = 'msg-tag';
        tag.textContent = 'INPUT';

        const badge = document.createElement('span');
        badge.className = 'msg-lang-badge';
        badge.textContent = sourceLang.short;

        meta.append(tag, badge);

        const body = document.createElement('div');
        body.className = 'msg-body';
        body.textContent = text;

        card.append(meta, body);
        row.appendChild(card);
        dom.chatFeed.appendChild(row);
        scrollToBottom();
    }

    function appendTypingIndicator() {
        hideWelcomeIfVisible();
        const row = document.createElement('div');
        row.className = 'msg-row is-translation';

        const card = document.createElement('div');
        card.className = 'typing-card';
        card.setAttribute('aria-label', 'Translating');
        card.innerHTML = '<span></span><span></span><span></span>';

        row.appendChild(card);
        dom.chatFeed.appendChild(row);
        scrollToBottom();
        return row;
    }

    function appendTranslationCard(translatedText, targetLang, metaInfo = {}, persist = true) {
        hideWelcomeIfVisible();
        if (persist) {
            state.messages.push({
                type: 'translation',
                text: translatedText,
                langCode: targetLang.code,
                usedFallback: Boolean(metaInfo.usedFallback),
                model: metaInfo.model || '',
            });
            saveHistory();
        }
        const row = document.createElement('div');
        row.className = 'msg-row is-translation';

        const card = document.createElement('div');
        card.className = 'msg-card translation-card';
        card.tabIndex = 0;
        card.setAttribute('role', 'button');
        card.setAttribute('aria-label', `Listen to translation in ${targetLang.short}`);

        const meta = document.createElement('div');
        meta.className = 'msg-meta';

        const tag = document.createElement('span');
        tag.className = 'msg-tag';
        tag.textContent = 'TRANSLATION';

        const badge = document.createElement('span');
        badge.className = 'msg-lang-badge';
        badge.textContent = targetLang.short;

        meta.append(tag, badge);

        const body = document.createElement('div');
        body.className = 'msg-body';
        body.textContent = translatedText;

        const footer = document.createElement('div');
        footer.className = 'msg-footer';

        const replayBtn = document.createElement('button');
        replayBtn.type = 'button';
        replayBtn.className = 'replay-btn';
        replayBtn.innerHTML = `${ICON_SPEAKER_ON}<span>Listen</span>`;

        footer.appendChild(replayBtn);

        if (metaInfo.usedFallback && metaInfo.model) {
            const fbBadge = document.createElement('span');
            fbBadge.className = 'fallback-badge';
            fbBadge.textContent = `Fallback: ${metaInfo.model}`;
            footer.appendChild(fbBadge);
        }

        const triggerSpeak = (e) => {
            if (e) {
                e.stopPropagation();
            }
            speakText(translatedText, targetLang.code, card);
        };

        replayBtn.addEventListener('click', triggerSpeak);
        card.addEventListener('click', triggerSpeak);
        card.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                triggerSpeak(e);
            }
        });

        card.append(meta, body, footer);
        row.appendChild(card);
        dom.chatFeed.appendChild(row);
        scrollToBottom();

        return card;
    }

    function updateInterimBubble(text, sourceLang) {
        if (!text.trim()) {
            removeInterimBubble();
            return;
        }
        hideWelcomeIfVisible();

        if (!state.interimNode) {
            const row = document.createElement('div');
            row.className = 'msg-row is-input';

            const card = document.createElement('div');
            card.className = 'msg-card interim-card';

            const meta = document.createElement('div');
            meta.className = 'msg-meta';

            const tag = document.createElement('span');
            tag.className = 'msg-tag';
            tag.textContent = 'LIVE TRANSCRIPT';

            const badge = document.createElement('span');
            badge.className = 'msg-lang-badge';
            badge.textContent = sourceLang.short;

            meta.append(tag, badge);

            const body = document.createElement('div');
            body.className = 'msg-body';

            card.append(meta, body);
            row.appendChild(card);
            dom.chatFeed.appendChild(row);
            state.interimNode = { row, body, badge };
        }

        state.interimNode.badge.textContent = sourceLang.short;
        state.interimNode.body.textContent = text;
        scrollToBottom();
    }

    function removeInterimBubble() {
        if (state.interimNode && state.interimNode.row.parentNode) {
            state.interimNode.row.remove();
        }
        state.interimNode = null;
    }

    // =========================================================================
    // TEXT-TO-SPEECH (WEB SPEECH SYNTHESIS)
    // =========================================================================
    function loadVoices() {
        if (!('speechSynthesis' in window)) {
            return;
        }
        state.voices = window.speechSynthesis.getVoices();
    }

    function selectBestVoice(langCode) {
        if (!state.voices.length) {
            loadVoices();
        }
        const exact = langCode.toLowerCase();
        const base = exact.split('-')[0];

        const exactMatches = state.voices.filter((v) => v.lang.toLowerCase() === exact);
        const prefixMatches = state.voices.filter((v) => v.lang.toLowerCase().startsWith(base));
        const pool = exactMatches.length ? exactMatches : prefixMatches;

        if (!pool.length) {
            return null;
        }

        // Prefer natural/online neural voices when available (e.g., Edge Natural or Google voices)
        const preferred =
            pool.find((v) => /natural|online/i.test(v.name)) ||
            pool.find((v) => /google/i.test(v.name)) ||
            pool[0];

        return preferred;
    }

    function speakText(text, langCode, cardElement = null) {
        if (!('speechSynthesis' in window) || !text.trim()) {
            return;
        }

        window.speechSynthesis.cancel();
        document.querySelectorAll('.translation-card.is-speaking').forEach((el) => {
            el.classList.remove('is-speaking');
        });

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = langCode;
        const voice = selectBestVoice(langCode);
        if (voice) {
            utterance.voice = voice;
        }

        utterance.onstart = () => {
            state.isSpeaking = true;
            if (cardElement) {
                cardElement.classList.add('is-speaking');
            }
            // Pause microphone capture while speaking to prevent echo feedback loop
            if (state.isListening && state.recognition) {
                state.pausedForTts = true;
                try {
                    state.recognition.stop();
                } catch (_) {
                    // Ignore stop race conditions
                }
            }
        };

        const finishSpeaking = () => {
            state.isSpeaking = false;
            if (cardElement) {
                cardElement.classList.remove('is-speaking');
            }
            if (state.pausedForTts) {
                state.pausedForTts = false;
                if (state.isListening) {
                    startRecognitionInstance();
                }
            }
        };

        utterance.onend = finishSpeaking;
        utterance.onerror = finishSpeaking;

        window.speechSynthesis.speak(utterance);
    }

    // =========================================================================
    // TRANSLATION API CALL
    // =========================================================================
    async function translateAndDisplay(rawText) {
        const text = rawText.trim();
        if (!text) {
            return;
        }

        const { source, target } = getActivePair();
        appendInputCard(text, source);
        const loaderRow = appendTypingIndicator();

        try {
            const response = await fetch('api.php?action=translate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    text,
                    sourceLang: source.promptName,
                    targetLang: target.promptName,
                }),
            });

            const data = await response.json();
            loaderRow.remove();

            if (!response.ok || !data.ok) {
                const msg = data.error || 'Translation failed. Please check your API settings.';
                appendNoticeCard(msg, data.code === 'MISSING_API_KEY' ? 'notice' : 'error');
                return;
            }

            const card = appendTranslationCard(data.translation, target, {
                usedFallback: Boolean(data.usedFallback),
                model: data.model,
            });

            if (state.autoSpeak) {
                speakText(data.translation, target.code, card);
            }
        } catch (err) {
            loaderRow.remove();
            appendNoticeCard(
                'Unable to reach the translation server. Please verify your connection and try again.',
                'error'
            );
        }
    }

    // =========================================================================
    // SPEECH RECOGNITION (WEB SPEECH API)
    // =========================================================================
    function startRecognitionInstance() {
        if (!SpeechRecognitionCtor) {
            state.isListening = false;
            updateListeningUI();
            appendNoticeCard(
                'Speech recognition is not supported in this browser. Please use Microsoft Edge or Google Chrome, or type your message below.'
            );
            return;
        }

        if (state.recognition) {
            try {
                state.recognition.onend = null;
                state.recognition.onerror = null;
                state.recognition.onresult = null;
                state.recognition.stop();
            } catch (_) {
                // Ignore cleanup error
            }
            state.recognition = null;
        }

        const { source } = getActivePair();
        const recognition = new SpeechRecognitionCtor();
        recognition.lang = source.code;
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.maxAlternatives = 1;

        recognition.onresult = (event) => {
            let interimText = '';
            let finalText = '';

            for (let i = event.resultIndex; i < event.results.length; i += 1) {
                const result = event.results[i];
                const transcript = result[0]?.transcript || '';
                if (result.isFinal) {
                    finalText += transcript;
                } else {
                    interimText += transcript;
                }
            }

            if (interimText.trim()) {
                updateInterimBubble(interimText, getActivePair().source);
            }

            if (finalText.trim()) {
                removeInterimBubble();
                translateAndDisplay(finalText);
            }
        };

        recognition.onerror = (event) => {
            const errCode = event.error;
            if (errCode === 'no-speech' || errCode === 'aborted') {
                return;
            }

            removeInterimBubble();

            if (errCode === 'network') {
                appendNoticeCard(
                    'Speech recognition needs an internet connection. Please check your connection and try again.'
                );
            } else if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
                appendNoticeCard(
                    'Microphone access was denied. Please allow microphone permission in your browser and try again.'
                );
                stopListening();
            } else if (errCode === 'audio-capture') {
                appendNoticeCard('No microphone was found. Please check your audio input device.');
                stopListening();
            } else {
                appendNoticeCard(`Speech recognition error (${errCode}). Please try again.`);
            }
        };

        recognition.onend = () => {
            removeInterimBubble();
            // Auto-restart while active and not paused for TTS playback
            if (state.isListening && !state.pausedForTts) {
                setTimeout(() => {
                    if (state.isListening && !state.pausedForTts) {
                        startRecognitionInstance();
                    }
                }, 220);
            }
        };

        state.recognition = recognition;
        try {
            recognition.start();
        } catch (err) {
            // Handle invalid state if already started
        }
    }

    function startListening() {
        if (!SpeechRecognitionCtor) {
            appendNoticeCard(
                'Speech recognition is not supported in this browser. Please use Microsoft Edge or Google Chrome, or type your message below.'
            );
            return;
        }
        state.isListening = true;
        state.pausedForTts = false;
        updateListeningUI();
        startRecognitionInstance();
    }

    function stopListening() {
        state.isListening = false;
        state.pausedForTts = false;
        removeInterimBubble();

        if (state.recognition) {
            try {
                state.recognition.onend = null;
                state.recognition.stop();
            } catch (_) {
                // Ignore
            }
            state.recognition = null;
        }
        updateListeningUI();
    }

    function restartListeningIfActive() {
        if (state.isListening && !state.pausedForTts) {
            startRecognitionInstance();
        }
        updateListeningUI();
    }

    // =========================================================================
    // SETTINGS MODAL LOGIC
    // =========================================================================
    function showSettingsFeedback(message, type = 'info') {
        dom.settingsFeedback.hidden = false;
        dom.settingsFeedback.className = `settings-feedback is-${type}`;
        dom.settingsFeedback.textContent = message;
    }

    function clearSettingsFeedback() {
        dom.settingsFeedback.hidden = true;
        dom.settingsFeedback.textContent = '';
    }

    function ensureSelectHasOption(selectEl, value) {
        if (!value) return;
        const exists = Array.from(selectEl.options).some((opt) => opt.value === value);
        if (!exists) {
            const option = document.createElement('option');
            option.value = value;
            option.textContent = value;
            selectEl.appendChild(option);
        }
        selectEl.value = value;
    }

    async function fetchSettings() {
        try {
            const res = await fetch('api.php?action=settings');
            const data = await res.json();
            if (data.ok) {
                state.settings = {
                    hasKey: Boolean(data.hasKey),
                    maskedKey: data.maskedKey || '',
                    primaryModel: data.primaryModel || 'gemini-3.5-flash-lite',
                    fallbackModel: data.fallbackModel || 'gemini-3.1-flash-lite',
                };
                ensureSelectHasOption(dom.selectPrimaryModel, state.settings.primaryModel);
                ensureSelectHasOption(dom.selectFallbackModel, state.settings.fallbackModel);
                updateSettingsBadgeUI();
            }
        } catch (_) {
            dom.apiStatusChip.textContent = 'API Offline';
        }
    }

    function openSettingsModal() {
        clearSettingsFeedback();
        dom.inputApiKey.value = '';
        dom.inputApiKey.type = 'password';
        dom.eyeIcon.innerHTML = ICON_EYE_OPEN;
        ensureSelectHasOption(dom.selectPrimaryModel, state.settings.primaryModel);
        ensureSelectHasOption(dom.selectFallbackModel, state.settings.fallbackModel);
        updateSettingsBadgeUI();
        dom.settingsModal.hidden = false;
        fetchSettings();
    }

    function closeSettingsModal() {
        dom.settingsModal.hidden = true;
    }

    async function handleTestApiConnection() {
        clearSettingsFeedback();
        dom.btnTestApi.disabled = true;
        dom.btnSaveSettings.disabled = true;
        showSettingsFeedback('Testing Gemini API connection...', 'info');

        try {
            const res = await fetch('api.php?action=test', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    apiKey: dom.inputApiKey.value.trim(),
                    primaryModel: dom.selectPrimaryModel.value,
                }),
            });

            const data = await res.json();
            if (res.ok && data.ok) {
                showSettingsFeedback(
                    data.message || `Connected to ${data.model} (${data.latencyMs} ms)`,
                    'success'
                );
            } else {
                showSettingsFeedback(data.error || 'Failed to connect to Gemini API.', 'error');
            }
        } catch (_) {
            showSettingsFeedback('Network error while testing Gemini API connection.', 'error');
        } finally {
            dom.btnTestApi.disabled = false;
            dom.btnSaveSettings.disabled = false;
        }
    }

    async function handleSaveSettings(e) {
        e.preventDefault();
        clearSettingsFeedback();
        dom.btnSaveSettings.disabled = true;
        dom.btnTestApi.disabled = true;
        showSettingsFeedback('Saving settings...', 'info');

        try {
            const res = await fetch('api.php?action=settings', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    apiKey: dom.inputApiKey.value.trim(),
                    primaryModel: dom.selectPrimaryModel.value,
                    fallbackModel: dom.selectFallbackModel.value,
                }),
            });

            const data = await res.json();
            if (res.ok && data.ok) {
                state.settings = {
                    hasKey: Boolean(data.hasKey),
                    maskedKey: data.maskedKey || '',
                    primaryModel: data.primaryModel,
                    fallbackModel: data.fallbackModel,
                };
                updateSettingsBadgeUI();
                showSettingsFeedback('Settings saved successfully.', 'success');
                setTimeout(() => {
                    closeSettingsModal();
                }, 450);
            } else {
                showSettingsFeedback(data.error || 'Could not save settings.', 'error');
            }
        } catch (_) {
            showSettingsFeedback('Network error while saving settings.', 'error');
        } finally {
            dom.btnSaveSettings.disabled = false;
            dom.btnTestApi.disabled = false;
        }
    }

    // =========================================================================
    // EVENT BINDINGS
    // =========================================================================
    function bindEvents() {
        dom.langA.addEventListener('change', () => {
            state.langA = dom.langA.value;
            savePreferences();
            updateDirectionUI();
            restartListeningIfActive();
        });

        dom.langB.addEventListener('change', () => {
            state.langB = dom.langB.value;
            savePreferences();
            updateDirectionUI();
            restartListeningIfActive();
        });

        dom.btnSwap.addEventListener('click', () => {
            const prevA = state.langA;
            state.langA = state.langB;
            state.langB = prevA;
            dom.langA.value = state.langA;
            dom.langB.value = state.langB;
            savePreferences();
            updateDirectionUI();
            restartListeningIfActive();
        });

        dom.btnDirAtoB.addEventListener('click', () => {
            if (state.direction !== 'AtoB') {
                state.direction = 'AtoB';
                savePreferences();
                updateDirectionUI();
                restartListeningIfActive();
            }
        });

        dom.btnDirBtoA.addEventListener('click', () => {
            if (state.direction !== 'BtoA') {
                state.direction = 'BtoA';
                savePreferences();
                updateDirectionUI();
                restartListeningIfActive();
            }
        });

        dom.btnListen.addEventListener('click', () => {
            if (state.isListening) {
                stopListening();
            } else {
                startListening();
            }
        });

        dom.btnAutoSpeak.addEventListener('click', () => {
            state.autoSpeak = !state.autoSpeak;
            savePreferences();
            if (!state.autoSpeak && 'speechSynthesis' in window) {
                window.speechSynthesis.cancel();
            }
            updateAutoSpeakUI();
        });

        dom.btnClear.addEventListener('click', () => {
            if ('speechSynthesis' in window) {
                window.speechSynthesis.cancel();
            }
            removeInterimBubble();
            clearStoredHistory();
            dom.chatFeed.querySelectorAll('.msg-row').forEach((node) => node.remove());
            if (dom.welcomePanel) {
                dom.welcomePanel.hidden = false;
            }
        });

        dom.composerForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const text = dom.messageInput.value.trim();
            if (!text) return;
            dom.messageInput.value = '';
            translateAndDisplay(text);
        });

        // Settings Modal
        dom.btnSettings.addEventListener('click', openSettingsModal);
        dom.apiStatusChip.addEventListener('click', openSettingsModal);
        dom.btnCloseModal.addEventListener('click', closeSettingsModal);
        dom.settingsModal.addEventListener('click', (e) => {
            if (e.target === dom.settingsModal) {
                closeSettingsModal();
            }
        });

        dom.btnToggleKey.addEventListener('click', () => {
            const isHidden = dom.inputApiKey.type === 'password';
            dom.inputApiKey.type = isHidden ? 'text' : 'password';
            dom.eyeIcon.innerHTML = isHidden ? ICON_EYE_CLOSED : ICON_EYE_OPEN;
        });

        dom.btnTestApi.addEventListener('click', handleTestApiConnection);
        dom.settingsForm.addEventListener('submit', handleSaveSettings);

        // Keyboard shortcuts: Spacebar ONLY switches Speaking Direction (never triggers other buttons)
        const isTextInputFocused = () => {
            const el = document.activeElement;
            if (!el) return false;
            const tag = el.tagName;
            return tag === 'INPUT' || tag === 'TEXTAREA' || el.isContentEditable;
        };

        document.addEventListener(
            'keydown',
            (e) => {
                if (e.key === 'Escape' && !dom.settingsModal.hidden) {
                    closeSettingsModal();
                    return;
                }

                if (e.code === 'Space' && dom.settingsModal.hidden) {
                    if (isTextInputFocused()) {
                        return;
                    }
                    e.preventDefault();
                    e.stopPropagation();

                    if (document.activeElement && document.activeElement !== document.body) {
                        document.activeElement.blur();
                    }

                    if (!e.repeat) {
                        state.direction = state.direction === 'AtoB' ? 'BtoA' : 'AtoB';
                        savePreferences();
                        updateDirectionUI();
                        restartListeningIfActive();
                    }
                }
            },
            true
        );

        document.addEventListener(
            'keyup',
            (e) => {
                if (e.code === 'Space' && dom.settingsModal.hidden && !isTextInputFocused()) {
                    e.preventDefault();
                    e.stopPropagation();
                }
            },
            true
        );

        if ('speechSynthesis' in window) {
            loadVoices();
            window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
        }
    }

    function init() {
        loadPreferences();
        populateLanguageSelects();
        updateDirectionUI();
        updateAutoSpeakUI();
        updateListeningUI();
        restoreHistory();
        bindEvents();
        fetchSettings();
    }

    init();
})();
