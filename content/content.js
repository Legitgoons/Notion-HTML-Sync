// content.js - Content Script (웹페이지에 주입됨)

console.log('Notion HTML Sync: Content script loaded');

// 팝업으로부터 메시지 수신
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'syncToNotion') {
        handleSyncToNotion(request.config)
            .then(result => sendResponse(result))
            .catch(error => sendResponse({ success: false, error: error.message }));

        // 비동기 응답을 위해 true 반환
        return true;
    }

    // Element Picker 시작
    if (request.action === 'startElementPicker') {
        startElementPicker();
        sendResponse({ success: true });
        return true;
    }
});

/**
 * Notion 동기화 처리
 */
async function handleSyncToNotion(config) {
    try {
        console.log('Syncing to Notion with config:', config);

        // 1. CSS Selector로 HTML 요소 찾기
        const element = document.querySelector(config.cssSelector);

        if (!element) {
            throw new Error(`선택자 "${config.cssSelector}"에 해당하는 요소를 찾을 수 없습니다.`);
        }

        console.log('Found element:', element);

        // 2. HTML을 Notion 블록으로 변환
        const blocks = htmlToNotionBlocks(element);

        if (blocks.length === 0) {
            throw new Error('변환할 콘텐츠가 없습니다.');
        }

        console.log('Converted blocks:', blocks);

        // 3. 제목 추출 (첫 번째 h1 또는 첫 번째 텍스트)
        const titleElement = element.querySelector('h1');
        const title = titleElement
            ? titleElement.textContent.trim()
            : element.textContent.trim().substring(0, 100);

        // 4. Background Worker로 데이터 전송 (CORS 우회!)
        const result = await sendToBackground({
            apiKey: config.apiKey,
            databaseId: config.databaseId,
            titleProperty: config.titleProperty || 'Name',
            title: title,
            blocks: blocks,
            properties: config.properties || [],
            pageUrl: window.location.href  // 현재 페이지 URL 전달
        });

        console.log('Background Worker result:', result);

        return result;

    } catch (error) {
        console.error('Error syncing to Notion:', error);
        return {
            success: false,
            error: error.message
        };
    }
}

/**
 * Background Worker로 데이터 전송
 */
async function sendToBackground(data) {
    return new Promise((resolve, reject) => {
        chrome.runtime.sendMessage({
            action: 'saveToNotion',
            data: data
        }, (response) => {
            if (chrome.runtime.lastError) {
                reject(new Error(chrome.runtime.lastError.message));
            } else {
                resolve(response);
            }
        });
    });
}

/**
 * 자동 동기화 설정 (MutationObserver)
 */
let observer = null;

async function setupAutoSync() {
    const result = await chrome.storage.sync.get(['notionConfig']);
    const config = result.notionConfig;

    if (!config || !config.autoSync) {
        // 자동 동기화 비활성화
        if (observer) {
            observer.disconnect();
            observer = null;
        }
        return;
    }

    // 이미 실행 중이면 중지
    if (observer) {
        observer.disconnect();
    }

    // MutationObserver로 DOM 변경 감지
    observer = new MutationObserver(debounce(() => {
        handleSyncToNotion(config);
    }, 2000)); // 2초 디바운스

    // 감시할 요소 찾기
    const targetElement = document.querySelector(config.cssSelector);

    if (targetElement) {
        observer.observe(targetElement, {
            childList: true,
            subtree: true,
            characterData: true
        });

        console.log('Auto-sync enabled for:', config.cssSelector);
    }
}

/**
 * Debounce 헬퍼
 */
function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

// 페이지 로드 시 자동 동기화 설정
setupAutoSync();

// 설정 변경 감지
chrome.storage.onChanged.addListener((changes, namespace) => {
    if (namespace === 'sync' && changes.notionConfig) {
        setupAutoSync();
    }
});
