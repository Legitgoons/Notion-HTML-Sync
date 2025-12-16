// html-to-notion.js - HTML을 Notion 블록으로 변환

/**
 * HTML 요소를 Notion 블록 배열로 변환
 * @param {HTMLElement} element - 변환할 HTML 요소
 * @returns {Array} Notion 블록 배열
 */
function htmlToNotionBlocks(element) {
    const blocks = [];

    // 모든 자식 노드를 순회하며 변환
    const children = Array.from(element.childNodes);

    for (const child of children) {
        const block = convertNodeToBlock(child);
        if (block) {
            if (Array.isArray(block)) {
                blocks.push(...block);
            } else {
                blocks.push(block);
            }
        }
    }

    return blocks;
}

/**
 * 단일 노드를 Notion 블록으로 변환
 * @param {Node} node - 변환할 노드
 * @returns {Object|Array|null} Notion 블록 또는 블록 배열
 */
function convertNodeToBlock(node) {
    // 텍스트 노드
    if (node.nodeType === Node.TEXT_NODE) {
        const text = node.textContent.trim();
        if (text) {
            return createParagraphBlock(text);
        }
        return null;
    }

    // 요소 노드가 아니면 무시
    if (node.nodeType !== Node.ELEMENT_NODE) {
        return null;
    }

    const tagName = node.tagName.toLowerCase();

    switch (tagName) {
        case 'h1':
            return createHeadingBlock(node.textContent, 1);
        case 'h2':
            return createHeadingBlock(node.textContent, 2);
        case 'h3':
            return createHeadingBlock(node.textContent, 3);
        case 'p':
            return createParagraphBlock(node.textContent);
        case 'br':
            if (isConsecutiveBr(node)) {
                return createParagraphBlock('');
            }
            return null;
        case 'img':
            // 1. src 속성 확인
            let imgSrc = node.src;

            // 2. Base64(Data URI)인 경우, 다른 속성에서 실제 URL 찾기 (Lazy Loading 대응)
            if (imgSrc.startsWith('data:')) {
                const candidates = [
                    'data-src', 'data-original', 'data-lazy-src', 'data-url',
                    'data-img-src', 'original-src', 'data-image', 'data-srcset',
                    'data-bg', 'data-full-url'
                ];

                for (const attr of candidates) {
                    const val = node.getAttribute(attr);
                    if (val && !val.startsWith('data:')) {
                        // srcset인 경우 첫 번째 URL만 추출
                        if (attr.includes('srcset')) {
                            imgSrc = val.split(',')[0].trim().split(' ')[0];
                        } else {
                            imgSrc = val;
                        }
                        break;
                    }
                }

                // 3. 여전히 Base64라면 srcset 표준 속성 확인
                if (imgSrc.startsWith('data:')) {
                    const srcset = node.getAttribute('srcset');
                    if (srcset) {
                        const firstSrc = srcset.split(',')[0].trim().split(' ')[0];
                        if (firstSrc && !firstSrc.startsWith('data:')) {
                            imgSrc = firstSrc;
                        }
                    }
                }
            }
            if (imgSrc.startsWith('data:')) {
                const altText = node.alt ? ` - ${node.alt}` : '';
                return createParagraphBlock(`⚠️ [이미지 저장 불가: Notion API는 Base64 이미지를 지원하지 않습니다. 원본 URL을 찾을 수 없습니다.${altText}]`);
            }
            return createImageBlock(imgSrc, node.alt);

        // 컨테이너 태그 (무조건 재귀 처리)
        case 'div':
        case 'section':
        case 'article':
        case 'main':
        case 'header':
        case 'footer':
        case 'aside':
        case 'figure': // figure 태그 추가
            return htmlToNotionBlocks(node);

        // 조건부 재귀 처리 (내부에 이미지가 있으면 분해, 없으면 텍스트로)
        case 'p':
        case 'li':
        case 'a':
        case 'span':
            // 내부에 이미지가 있는지 확인
            if (node.querySelector('img')) {
                return htmlToNotionBlocks(node);
            }

            // 이미지가 없으면 기존 방식대로 처리
            if (tagName === 'p') return createParagraphBlock(node.textContent);
            if (tagName === 'a') return createParagraphBlock(node.textContent, node.href);
            if (tagName === 'li') return createParagraphBlock(`• ${node.textContent}`); // 리스트 아이템 흉내

            // span 등은 텍스트가 있으면 paragraph로
            const text = node.textContent.trim();
            return text ? createParagraphBlock(text) : null;

        // case 'br': 제거 (위에서 처리됨)

        case 'ul':
            // 내부에 이미지가 있으면 리스트 구조를 깨고 블록으로 변환
            if (node.querySelector('img')) {
                return htmlToNotionBlocks(node);
            }
            return convertListBlocks(node, 'bulleted_list_item');

        case 'ol':
            if (node.querySelector('img')) {
                return htmlToNotionBlocks(node);
            }
            return convertListBlocks(node, 'numbered_list_item');

        case 'blockquote':
            return createQuoteBlock(node.textContent);

        case 'code':
        case 'pre':
            return createCodeBlock(node.textContent);

        default:
            // 지원하지 않는 태그는 텍스트로 변환
            const defaultText = node.textContent.trim();
            if (defaultText) {
                return createParagraphBlock(defaultText);
            }
            return null;
    }
}

/**
 * Heading 블록 생성
 */
function createHeadingBlock(text, level) {
    const type = `heading_${level}`;
    return {
        object: 'block',
        type: type,
        [type]: {
            rich_text: createRichText(text)
        }
    };
}

/**
 * Paragraph 블록 생성
 */
function createParagraphBlock(text, url = null) {
    const richText = createRichText(text, url);
    return {
        object: 'block',
        type: 'paragraph',
        paragraph: {
            rich_text: richText
        }
    };
}

/**
 * Image 블록 생성
 */
function createImageBlock(url, alt = '') {
    // 상대 URL을 절대 URL로 변환
    const absoluteUrl = new URL(url, window.location.href).href;

    return {
        object: 'block',
        type: 'image',
        image: {
            type: 'external',
            external: {
                url: absoluteUrl
            },
            caption: alt ? createRichText(alt) : []
        }
    };
}

/**
 * List 블록들 생성
 */
function convertListBlocks(listElement, type) {
    const blocks = [];
    const items = listElement.querySelectorAll('li');

    items.forEach(item => {
        blocks.push({
            object: 'block',
            type: type,
            [type]: {
                rich_text: createRichText(item.textContent)
            }
        });
    });

    return blocks;
}

/**
 * Quote 블록 생성
 */
function createQuoteBlock(text) {
    return {
        object: 'block',
        type: 'quote',
        quote: {
            rich_text: createRichText(text)
        }
    };
}

/**
 * Code 블록 생성
 */
function createCodeBlock(text) {
    return {
        object: 'block',
        type: 'code',
        code: {
            rich_text: createRichText(text),
            language: 'plain text'
        }
    };
}

/**
 * Rich Text 객체 생성
 */
function createRichText(text, url = null) {
    const trimmedText = text.trim();

    if (!trimmedText) {
        return [{ type: 'text', text: { content: ' ' } }];
    }

    // Notion API는 2000자 제한이 있음
    const chunks = splitTextIntoChunks(trimmedText, 2000);

    return chunks.map(chunk => ({
        type: 'text',
        text: {
            content: chunk,
            link: url ? { url: url } : null
        }
    }));
}

/**
 * 텍스트를 청크로 분할 (Notion 2000자 제한 대응)
 */
function splitTextIntoChunks(text, maxLength) {
    if (text.length <= maxLength) {
        return [text];
    }

    const chunks = [];
    let currentChunk = '';

    const words = text.split(' ');

    for (const word of words) {
        if ((currentChunk + word).length > maxLength) {
            chunks.push(currentChunk.trim());
            currentChunk = word + ' ';
        } else {
            currentChunk += word + ' ';
        }
    }

    if (currentChunk.trim()) {
        chunks.push(currentChunk.trim());
    }

    return chunks;
}

/**
 * HTML 문자열을 Notion 블록으로 변환
 * @param {string} htmlString - HTML 문자열
 * @returns {Array} Notion 블록 배열
 */
function convertHTMLStringToBlocks(htmlString) {
    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = htmlString;
    return htmlToNotionBlocks(tempDiv);
}

/**
 * 이전 형제 노드가 BR인지 확인 (공백 텍스트 노드 무시)
 */
function isConsecutiveBr(node) {
    let prev = node.previousSibling;

    while (prev) {
        // 텍스트 노드인 경우
        if (prev.nodeType === Node.TEXT_NODE) {
            // 공백만 있는 텍스트는 건너뜀 (줄바꿈/들여쓰기 등)
            if (!prev.textContent.trim()) {
                prev = prev.previousSibling;
                continue;
            }
            // 내용이 있는 텍스트면 연속된 BR이 아님
            return false;
        }

        // 요소 노드인 경우
        if (prev.nodeType === Node.ELEMENT_NODE) {
            // BR 태그인지 확인
            return prev.tagName.toLowerCase() === 'br';
        }

        prev = prev.previousSibling;
    }

    return false;
}
