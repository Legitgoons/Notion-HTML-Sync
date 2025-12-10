// Element Picker 상태
let isPickerActive = false;
let highlightOverlay = null;
let currentElement = null;

/**
 * Element Picker 시작
 */
function startElementPicker() {
    if (isPickerActive) return;

    isPickerActive = true;
    createHighlightOverlay();

    // 이벤트 리스너 등록
    document.addEventListener('mousemove', handleMouseMove, true);
    document.addEventListener('click', handleClick, true);
    document.addEventListener('keydown', handleKeyDown, true);

    console.log('Element Picker activated');
}

/**
 * Element Picker 종료
 */
function stopElementPicker() {
    isPickerActive = false;

    // 하이라이트 제거
    if (highlightOverlay) {
        highlightOverlay.remove();
        highlightOverlay = null;
    }

    // 이벤트 리스너 제거
    document.removeEventListener('mousemove', handleMouseMove, true);
    document.removeEventListener('click', handleClick, true);
    document.removeEventListener('keydown', handleKeyDown, true);

    currentElement = null;
    console.log('Element Picker deactivated');
}

/**
 * 하이라이트 오버레이 생성
 */
function createHighlightOverlay() {
    highlightOverlay = document.createElement('div');
    highlightOverlay.id = 'notion-sync-highlight';
    highlightOverlay.style.cssText = `
        position: absolute;
        border: 3px solid #667eea;
        background: rgba(102, 126, 234, 0.1);
        pointer-events: none;
        z-index: 2147483647;
        transition: all 0.1s ease;
        box-shadow: 0 0 0 2000px rgba(0, 0, 0, 0.3);
    `;
    document.body.appendChild(highlightOverlay);
}

/**
 * 마우스 이동 시 하이라이트
 */
function handleMouseMove(event) {
    if (!isPickerActive) return;

    currentElement = event.target;

    // 하이라이트 오버레이 자체는 무시
    if (currentElement === highlightOverlay) return;

    // 하이라이트 위치 업데이트
    const rect = currentElement.getBoundingClientRect();
    highlightOverlay.style.top = `${rect.top + window.scrollY}px`;
    highlightOverlay.style.left = `${rect.left + window.scrollX}px`;
    highlightOverlay.style.width = `${rect.width}px`;
    highlightOverlay.style.height = `${rect.height}px`;
}

/**
 * 클릭 시 Selector 생성
 */
function handleClick(event) {
    if (!isPickerActive) return;

    event.preventDefault();
    event.stopPropagation();

    const selector = generateSelector(currentElement);

    console.log('Selected element:', currentElement);
    console.log('Generated selector:', selector);

    // chrome.storage에 저장 (popup이 실시간으로 감지)
    const hostname = window.location.hostname;
    chrome.storage.sync.get(['siteConfigs', 'notionConfig'], (result) => {
        const siteConfigs = result.siteConfigs || {};
        // 현재 도메인 설정이 있으면 사용, 없으면 전역 설정 복사
        const currentConfig = siteConfigs[hostname] || result.notionConfig || {};

        currentConfig.cssSelector = selector;
        siteConfigs[hostname] = currentConfig;

        chrome.storage.sync.set({
            siteConfigs: siteConfigs,
            notionConfig: currentConfig
        }, () => {
            console.log('Selector saved to storage for ' + hostname, selector);
        });
    });

    // 메시지도 전송 (호환성)
    chrome.runtime.sendMessage({
        action: 'elementSelected',
        selector: selector
    });

    stopElementPicker();
}

/**
 * ESC 키로 취소
 */
function handleKeyDown(event) {
    if (event.key === 'Escape') {
        chrome.runtime.sendMessage({
            action: 'pickerCancelled'
        });
        stopElementPicker();
    }
}

/**
 * CSS Selector 생성
 */
function generateSelector(element) {
    // 하이라이트 오버레이는 제외
    if (element.id === 'notion-sync-highlight') {
        return '';
    }

    // 1. ID가 있으면 사용 (가장 우선순위)
    if (element.id) {
        return `#${element.id}`;
    }

    // 2. 고유한 클래스 찾기
    if (element.className && typeof element.className === 'string') {
        const classes = element.className.split(' ').filter(c => c.trim());
        if (classes.length > 0) {
            // 모든 클래스 조합 시도
            const fullSelector = `.${classes.join('.')}`;
            if (document.querySelectorAll(fullSelector).length === 1) {
                return fullSelector;
            }

            // 첫 번째 클래스만 사용
            const firstClassSelector = `.${classes[0]}`;
            if (document.querySelectorAll(firstClassSelector).length === 1) {
                return firstClassSelector;
            }

            // 고유하지 않더라도 첫 번째 클래스 반환 (사용자가 수동으로 조정 가능)
            return firstClassSelector;
        }
    }

    // 3. 태그명 + 부모의 selector를 결합
    const parent = element.parentElement;
    if (parent && parent !== document.body) {
        const siblings = Array.from(parent.children).filter(child =>
            child.tagName === element.tagName
        );

        if (siblings.length > 1) {
            const index = siblings.indexOf(element) + 1;
            const parentSelector = generateSelector(parent);
            return `${parentSelector} > ${element.tagName.toLowerCase()}:nth-of-type(${index})`;
        } else {
            const parentSelector = generateSelector(parent);
            return `${parentSelector} > ${element.tagName.toLowerCase()}`;
        }
    }

    // 4. 최후에는 태그명만
    return element.tagName.toLowerCase();
}
