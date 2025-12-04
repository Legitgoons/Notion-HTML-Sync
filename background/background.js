// background.js - Background Service Worker
// CORS 우회하여 Notion API 호출

console.log('Notion HTML Sync: Background Service Worker loaded');

/**
 * Content Script로부터 메시지 수신
 */
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'saveToNotion') {
        handleSaveToNotion(request.data)
            .then(result => sendResponse(result))
            .catch(error => sendResponse({ success: false, error: error.message }));

        // 비동기 응답을 위해 true 반환
        return true;
    }
});

/**
 * Notion에 페이지 저장
 */
async function handleSaveToNotion(data) {
    const { apiKey, databaseId, titleProperty, title, blocks, properties, pageUrl } = data;

    try {
        console.log('Saving to Notion...', { databaseId, title, blockCount: blocks.length, propertyCount: properties?.length || 0 });

        // Notion API 호출
        const result = await createNotionPage(apiKey, databaseId, titleProperty, title, blocks, properties, pageUrl);

        console.log('Save successful:', result);

        return {
            success: true,
            pageUrl: result.url,
            pageId: result.id
        };
    } catch (error) {
        console.error('Save failed:', error);
        return {
            success: false,
            error: error.message
        };
    }
}

/**
 * Notion API로 페이지 생성 (동적 프로퍼티 + 100-block 제한 처리)
 */
async function createNotionPage(apiKey, databaseId, titlePropertyName, title, blocks, properties, pageUrl) {
    const url = 'https://api.notion.com/v1/pages';
    const now = new Date().toISOString();

    // Notion API는 children에 최대 100개 블록만 허용
    const MAX_BLOCKS = 100;
    const firstChunk = blocks.slice(0, MAX_BLOCKS);
    const remainingChunks = [];

    for (let i = MAX_BLOCKS; i < blocks.length; i += MAX_BLOCKS) {
        remainingChunks.push(blocks.slice(i, i + MAX_BLOCKS));
    }

    console.log(`Total blocks: ${blocks.length}, First chunk: ${firstChunk.length}, Remaining chunks: ${remainingChunks.length}`);

    // 동적으로 프로퍼티 객체 생성
    const pageProperties = {
        // Title 프로퍼티 (필수)
        [titlePropertyName]: {
            title: [{
                text: { content: title }
            }]
        }
    };

    // 추가 프로퍼티 처리
    if (properties && properties.length > 0) {
        properties.forEach(prop => {
            try {
                const value = resolvePropertyValue(prop.value, now, pageUrl);
                pageProperties[prop.name] = buildPropertyValue(prop.type, value);
            } catch (error) {
                console.warn(`Failed to add property "${prop.name}":`, error);
            }
        });
    }

    const response = await fetch(url, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
            'Notion-Version': '2022-06-28'
        },
        body: JSON.stringify({
            parent: { database_id: databaseId },
            properties: pageProperties,
            children: firstChunk
        })
    });

    if (!response.ok) {
        const error = await response.json();
        console.error('Notion API Error:', error);
        throw new Error(error.message || `API Error: ${response.status}`);
    }

    const pageData = await response.json();
    const pageId = pageData.id;

    // 2. 나머지 블록들 추가 (append children API)
    if (remainingChunks.length > 0) {
        console.log(`Appending ${remainingChunks.length} additional chunks...`);

        for (let i = 0; i < remainingChunks.length; i++) {
            const chunk = remainingChunks[i];
            console.log(`Appending chunk ${i + 1}/${remainingChunks.length} (${chunk.length} blocks)...`);

            await appendBlockChildren(apiKey, pageId, chunk);
        }

        console.log('All blocks appended successfully');
    }

    return pageData;
}

/**
 * 프로퍼티 값 해석 (특수 값 처리)
 */
function resolvePropertyValue(value, now, pageUrl) {
    if (value === 'today') return now.split('T')[0];  // YYYY-MM-DD
    if (value === 'now') return now;  // ISO 8601
    if (value === 'page_url') return pageUrl || '';
    return value;
}

/**
 * 타입별 프로퍼티 값 생성
 */
function buildPropertyValue(type, value) {
    switch (type) {
        case 'rich_text':
            return { rich_text: [{ text: { content: value || '' } }] };

        case 'number':
            const num = parseFloat(value);
            return { number: isNaN(num) ? 0 : num };

        case 'select':
            return { select: value ? { name: String(value) } : null };

        case 'multi_select':
            const items = value ? value.split(',').map(v => ({ name: v.trim() })).filter(v => v.name) : [];
            return { multi_select: items };

        case 'date':
            return { date: value ? { start: value } : null };

        case 'checkbox':
            return { checkbox: value === 'true' || value === true };

        case 'url':
            return { url: value || null };

        case 'email':
            return { email: value || null };

        case 'phone_number':
            return { phone_number: value || null };

        case 'status':
            return { status: value ? { name: String(value) } : null };

        default:
            return { rich_text: [{ text: { content: value || '' } }] };
    }
}

/**
 * 페이지에 블록 추가 (Append Block Children API)
 */
async function appendBlockChildren(apiKey, blockId, children) {
    const url = `https://api.notion.com/v1/blocks/${blockId}/children`;

    const response = await fetch(url, {
        method: 'PATCH',
        headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
            'Notion-Version': '2022-06-28'
        },
        body: JSON.stringify({ children })
    });

    if (!response.ok) {
        const error = await response.json();
        console.error('Append Block Children Error:', error);
        throw new Error(error.message || `Append Error: ${response.status}`);
    }

    return await response.json();
}
