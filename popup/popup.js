// popup.js - Extension 팝업 로직

// DOM 요소
const apiKeyInput = document.getElementById('apiKey');
const databaseIdInput = document.getElementById('databaseId');
const cssSelectorInput = document.getElementById('cssSelector');
const autoSyncCheckbox = document.getElementById('autoSync');
const saveBtn = document.getElementById('saveBtn');
const statusDiv = document.getElementById('status');
const lastSyncDiv = document.getElementById('lastSync');
const pickElementBtn = document.getElementById('pickElementBtn');

// Property 관련 DOM 요소
const titlePropertyInput = document.getElementById('titleProperty');
const propertiesContainer = document.getElementById('propertiesContainer');
const addPropertyBtn = document.getElementById('addPropertyBtn');

// 페이지 로드 시 저장된 설정 불러오기
document.addEventListener('DOMContentLoaded', async () => {
    const config = await loadConfig();

    if (config) {
        apiKeyInput.value = config.apiKey || '';
        databaseIdInput.value = config.databaseId || '';
        cssSelectorInput.value = config.cssSelector || '.blog-content';
        autoSyncCheckbox.checked = config.autoSync || false;

        // Property 설정 로드
        titlePropertyInput.value = config.titleProperty || 'Name';

        if (config.properties && config.properties.length > 0) {
            config.properties.forEach(prop => {
                addPropertyItem(prop);
            });
        }

        // 마지막 저장 시간 표시
        if (config.lastSync) {
            showLastSync(config.lastSync);
        }
    }
});

// Content Script로부터 선택된 Selector 수신
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'elementSelected') {
        cssSelectorInput.value = request.selector;
        pickElementBtn.classList.remove('active');
        pickElementBtn.textContent = '🎯 요소 선택';

        // 설정 자동 저장
        loadConfig().then(config => {
            saveConfig({
                ...config,
                cssSelector: request.selector
            });
        });

        showStatus('success', `✅ Selector 선택됨: ${request.selector}`);
        sendResponse({ success: true });
    }

    if (request.action === 'pickerCancelled') {
        pickElementBtn.classList.remove('active');
        pickElementBtn.textContent = '🎯 요소 선택';
        sendResponse({ success: true });
    }
});

// Helper: 현재 탭의 Hostname 가져오기
async function getCurrentHostname() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.url) return null;
    try {
        return new URL(tab.url).hostname;
    } catch (e) {
        return null;
    }
}

// chrome.storage 변경 감지 (Element Picker가 selector 업데이트 시)
chrome.storage.onChanged.addListener(async (changes, namespace) => {
    if (namespace === 'sync') {
        const hostname = await getCurrentHostname();
        let newConfig = null;

        // 1. siteConfigs 변경 확인
        if (changes.siteConfigs && hostname) {
            const newSiteConfigs = changes.siteConfigs.newValue;
            if (newSiteConfigs && newSiteConfigs[hostname]) {
                newConfig = newSiteConfigs[hostname];
            }
        }

        // 2. Fallback: notionConfig 변경 확인 (호환성)
        if (!newConfig && changes.notionConfig) {
            newConfig = changes.notionConfig.newValue;
        }

        if (newConfig && newConfig.cssSelector) {
            // 입력 필드 업데이트
            cssSelectorInput.value = newConfig.cssSelector;

            // 버튼 상태 초기화
            pickElementBtn.classList.remove('active');
            pickElementBtn.textContent = '🎯 요소 선택';

            // 상태 메시지 표시
            showStatus('success', `✅ Selector 선택됨: ${newConfig.cssSelector}`);
        }
    }
});

// 설정 저장
async function loadConfig() {
    const hostname = await getCurrentHostname();
    return new Promise((resolve) => {
        chrome.storage.sync.get(['siteConfigs', 'notionConfig'], (result) => {
            // 1. 해당 도메인 설정이 있으면 우선 사용
            if (hostname && result.siteConfigs && result.siteConfigs[hostname]) {
                resolve(result.siteConfigs[hostname]);
                return;
            }
            // 2. 없으면 전역(최근) 설정 반환 (기본값 채우기 용도)
            resolve(result.notionConfig || {});
        });
    });
}

// 설정 저장
async function saveConfig(config) {
    const hostname = await getCurrentHostname();
    if (!hostname) return;

    return new Promise((resolve) => {
        chrome.storage.sync.get(['siteConfigs'], (result) => {
            const siteConfigs = result.siteConfigs || {};

            // 도메인별 설정 저장
            siteConfigs[hostname] = config;

            // 전역 설정도 업데이트 (최근 사용값으로 유지)
            chrome.storage.sync.set({
                siteConfigs: siteConfigs,
                notionConfig: config
            }, () => {
                resolve();
            });
        });
    });
}

// "요소 선택" 버튼 클릭
pickElementBtn.addEventListener('click', async () => {
    try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

        // Content Script에 Element Picker 활성화 메시지 전송
        chrome.tabs.sendMessage(tab.id, {
            action: 'startElementPicker'
        }, (response) => {
            if (chrome.runtime.lastError) {
                showStatus('error', '페이지를 새로고침 후 다시 시도해주세요.');
                return;
            }

            if (response && response.success) {
                // 버튼 상태 변경
                pickElementBtn.classList.add('active');
                pickElementBtn.textContent = '🎯 선택 중... (ESC로 취소)';
            }
        });
    } catch (error) {
        showStatus('error', `오류: ${error.message}`);
    }
});

// "지금 저장" 버튼 클릭
saveBtn.addEventListener('click', async () => {
    const apiKey = apiKeyInput.value.trim();
    const databaseId = databaseIdInput.value.trim();
    const cssSelector = cssSelectorInput.value.trim();
    const autoSync = autoSyncCheckbox.checked;

    // 유효성 검사
    if (!apiKey) {
        showStatus('error', 'Notion API Key를 입력해주세요.');
        return;
    }

    if (!databaseId) {
        showStatus('error', 'Database ID를 입력해주세요.');
        return;
    }

    if (!cssSelector) {
        showStatus('error', 'CSS Selector를 입력해주세요.');
        return;
    }

    // 설정 저장
    const config = {
        apiKey,
        databaseId,
        cssSelector,
        autoSync,
        lastSync: null
    };

    await saveConfig(config);

    // 버튼 로딩 상태
    saveBtn.disabled = true;
    saveBtn.classList.add('loading');
    saveBtn.querySelector('.btn-text').textContent = '저장 중...';

    // 현재 탭에 메시지 전송
    chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
        try {
            const response = await chrome.tabs.sendMessage(tabs[0].id, {
                action: 'syncToNotion',
                config: config
            });

            if (response && response.success) {
                // 성공
                config.lastSync = new Date().toISOString();
                await saveConfig(config);

                showStatus('success', '✅ Notion에 저장되었습니다!');
                showLastSync(config.lastSync);
            } else {
                // 실패
                showStatus('error', response?.error || '저장에 실패했습니다.');
            }
        } catch (error) {
            showStatus('error', `오류: ${error.message}`);
        } finally {
            // 버튼 상태 복원
            saveBtn.disabled = false;
            saveBtn.classList.remove('loading');
            saveBtn.querySelector('.btn-text').textContent = '지금 저장';
        }
    });
});

// 상태 메시지 표시
function showStatus(type, message) {
    statusDiv.className = `status ${type}`;
    statusDiv.querySelector('.status-message').textContent = message;
    statusDiv.classList.remove('hidden');

    // 3초 후 자동 숨김
    setTimeout(() => {
        statusDiv.classList.add('hidden');
    }, 3000);
}

// 마지막 저장 시간 표시
function showLastSync(isoString) {
    const date = new Date(isoString);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);

    let timeText;
    if (diffMins < 1) {
        timeText = '방금 전';
    } else if (diffMins < 60) {
        timeText = `${diffMins}분 전`;
    } else if (diffMins < 1440) {
        const hours = Math.floor(diffMins / 60);
        timeText = `${hours}시간 전`;
    } else {
        const days = Math.floor(diffMins / 1440);
        timeText = `${days}일 전`;
    }

    lastSyncDiv.querySelector('.last-sync-time').textContent = timeText;
    lastSyncDiv.classList.remove('hidden');
}

// 설정 변경 시 자동 저장
[apiKeyInput, databaseIdInput, cssSelectorInput, autoSyncCheckbox].forEach(input => {
    input.addEventListener('change', async () => {
        const config = {
            apiKey: apiKeyInput.value.trim(),
            databaseId: databaseIdInput.value.trim(),
            cssSelector: cssSelectorInput.value.trim(),
            autoSync: autoSyncCheckbox.checked,
            lastSync: (await loadConfig())?.lastSync || null
        };
        await saveConfig(config);
    });
});

// ===== Property Management =====

// 프로퍼티 추가 버튼
addPropertyBtn.addEventListener('click', () => {
    addPropertyItem();
});

// 프로퍼티 아이템 추가
function addPropertyItem(data = null) {
    const id = data?.id || `prop_${Date.now()}`;

    const item = document.createElement('div');
    item.className = 'property-item';
    item.dataset.id = id;
    item.innerHTML = `
        <div class="property-row">
            <input type="text" placeholder="프로퍼티 이름" class="prop-name" value="${data?.name || ''}">
            <select class="prop-type">
                <option value="rich_text" ${data?.type === 'rich_text' ? 'selected' : ''}>텍스트</option>
                <option value="number" ${data?.type === 'number' ? 'selected' : ''}>숫자</option>
                <option value="select" ${data?.type === 'select' ? 'selected' : ''}>선택</option>
                <option value="multi_select" ${data?.type === 'multi_select' ? 'selected' : ''}>다중 선택</option>
                <option value="date" ${data?.type === 'date' ? 'selected' : ''}>날짜</option>
                <option value="checkbox" ${data?.type === 'checkbox' ? 'selected' : ''}>체크박스</option>
                <option value="url" ${data?.type === 'url' ? 'selected' : ''}>URL</option>
                <option value="email" ${data?.type === 'email' ? 'selected' : ''}>이메일</option>
                <option value="phone_number" ${data?.type === 'phone_number' ? 'selected' : ''}>전화번호</option>
                <option value="status" ${data?.type === 'status' ? 'selected' : ''}>상태</option>
            </select>
        </div>
        <div class="property-row">
            <input type="text" placeholder="값 (예: today, page_url, 고정값)" class="prop-value" value="${data?.value || ''}">
            <button type="button" class="btn-delete">🗑️</button>
        </div>
    `;

    // 삭제 버튼
    item.querySelector('.btn-delete').addEventListener('click', () => {
        item.remove();
        saveAllProperties();
    });

    // 값 변경 시 자동 저장
    item.querySelectorAll('input, select').forEach(el => {
        el.addEventListener('change', saveAllProperties);
    });

    propertiesContainer.appendChild(item);
}

// 모든 프로퍼티 저장
async function saveAllProperties() {
    const config = await loadConfig() || {};

    const properties = [];
    document.querySelectorAll('.property-item').forEach(item => {
        const name = item.querySelector('.prop-name').value.trim();
        if (name) {  // 이름이 있는 것만 저장
            properties.push({
                id: item.dataset.id,
                name: name,
                type: item.querySelector('.prop-type').value,
                value: item.querySelector('.prop-value').value
            });
        }
    });

    config.titleProperty = titlePropertyInput.value.trim() || 'Name';
    config.properties = properties;

    await saveConfig(config);
}

// Title 프로퍼티 변경 시 저장
titlePropertyInput.addEventListener('change', saveAllProperties);

// [COMMIT 2] ===== Settings Modal =====
const viewSettingsBtn = document.getElementById('viewSettingsBtn');

viewSettingsBtn.addEventListener('click', async () => {
    const { siteConfigs } = await chrome.storage.sync.get(['siteConfigs']);
    showSettingsModal(siteConfigs || {});
});

function showSettingsModal(siteConfigs) {
    // 모달 생성
    const modal = document.createElement('div');
    modal.className = 'settings-modal';
    modal.innerHTML = `
        <div class="modal-content">
            <div class="modal-header">
                <h3>⚙️ 저장된 사이트 설정</h3>
                <button class="btn-close">✕</button>
            </div>
            <div class="modal-body">
                ${Object.keys(siteConfigs).length === 0
            ? '<p class="empty-msg">저장된 설정이 없습니다.</p>'
            : renderSiteList(siteConfigs)}
            </div>
        </div>
    `;

    document.body.appendChild(modal);

    // 닫기 이벤트
    modal.querySelector('.btn-close').addEventListener('click', () => modal.remove());
    modal.addEventListener('click', (e) => {
        if (e.target === modal) modal.remove();
    });

    // 삭제 이벤트 위임
    modal.querySelector('.modal-body').addEventListener('click', async (e) => {
        if (e.target.closest('.btn-delete-site')) {
            const hostname = e.target.closest('.btn-delete-site').dataset.host;
            if (confirm(`${hostname} 설정을 삭제하시겠습니까?`)) {
                await deleteSiteConfig(hostname);
                modal.remove(); // 닫고 다시 열거나 갱신 (여기선 닫음)
                showStatus('success', '설정이 삭제되었습니다.');
            }
        }
    });
}

function renderSiteList(siteConfigs) {
    return Object.entries(siteConfigs).map(([host, config]) => `
        <div class="site-item">
            <div class="site-info">
                <div class="site-host">${host}</div>
                <div class="site-selector">Selector: <code>${config.cssSelector || 'N/A'}</code></div>
                <div class="site-db">DB: ${config.databaseId ? config.databaseId.slice(0, 8) + '...' : 'N/A'}</div>
            </div>
            <button class="btn-delete-site" data-host="${host}" title="삭제">🗑️</button>
        </div>
    `).join('');
}

async function deleteSiteConfig(hostname) {
    const { siteConfigs } = await chrome.storage.sync.get(['siteConfigs']);
    if (siteConfigs && siteConfigs[hostname]) {
        delete siteConfigs[hostname];
        await chrome.storage.sync.set({ siteConfigs });
    }
}
