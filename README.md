# Notion HTML Sync - Chrome Extension

웹페이지의 HTML 콘텐츠를 Notion 데이터베이스에 자동으로 저장하는 Chrome Extension입니다.

![Notion Sync Icon](icons/icon128.png)

## 제작 이유

이 플러그인은 노션을 사용하면서 겪었던 다음 **세 가지 불편함**을 해결하기 위해 만들어졌습니다:

1. **이미지 복사의 어려움** 🖼️
   - 웹페이지의 이미지를 일일이 저장하거나 복사해서 옮기는 과정이 매우 번거로웠습니다.
2. **100개 블록 제한** 🚫
   - 노션에 긴 콘텐츠를 복사/붙여넣기 할 때 발생하는 **100개 블록 제한**으로 인해 내용을 나눠서 옮겨야 했습니다.
3. **클립보드 포맷 문제** 📋
   - 웹 콘텐츠를 단순히 복사/붙여넣기 할 때 서식이 깨지거나 원하지 않는 형태로 들어가는 **클립보드 포맷(Clipboard Format)** 문제가 있었습니다.

이 도구를 사용하면 HTML을 직접 파싱하여 노션 블록으로 변환하므로, 이러한 제약 없이 깔끔하게 콘텐츠를 저장할 수 있습니다.

## 📦 설치 방법

### 1. Notion Integration 생성

1. [Notion Integrations](https://www.notion.so/my-integrations) 페이지 접속
2. **"+ New integration"** 클릭
3. 이름 입력 (예: "HTML Sync")
4. **Capabilities**에서 다음 권한 선택:
   - ✅ Read content
   - ✅ Insert content
   - ✅ Update content
5. **Submit** 클릭
6. **Internal Integration Token** 복사 (형식: `secret_...`)

### 2. Notion Database 준비

1. Notion에서 새로운 Database 생성
2. 다음 속성들을 추가:
   - 필수 속성
     - **Name** (Title) - 제목
   - 선택 속성
     - **Test Number** (Number) - 테스트 번호
     - **Execution Time** (Date) - 실행 시간
     - **Date** (Date) - 날짜
     - **Feedback** (Text) - 피드백
     - **Status** (Select) - 상태 (예: "Review needed", "Done" 등)

3. Database를 Integration에 연결:
   - Database 페이지 우측 상단 **"..."** 클릭
   - **"Add connections"** → 생성한 Integration 선택

4. Database ID 복사:
   - Database URL에서 추출: `https://notion.so/workspace/{database_id}?v=...`
   - 또는 **Share** → **Copy link**에서 추출

### 3. Extension 설치

#### 개발자 모드로 설치 (로컬 테스트)

1. Chrome 브라우저에서 `chrome://extensions/` 접속
2. 우측 상단 **"개발자 모드"** 활성화
3. **"압축 해제된 확장 프로그램을 로드합니다"** 클릭
4. `notion-html-sync` 폴더 선택
5. Extension이 설치됨!

## 🚀 사용 방법

### 기본 사용법

1. 저장하고 싶은 웹페이지 열기
2. Extension 아이콘 클릭 (툴바)
3. 설정 입력:
   - **Notion API Key**: Integration Token 입력
   - **Database ID**: Database ID 입력
   - **CSS Selector**: 추출할 영역의 CSS Selector (예: `.blog-content`, `#main`, `article`)
4. **"💾 지금 저장"** 버튼 클릭
5. 성공 메시지 확인 후 Notion Database 확인!

### CSS Selector 예시

```css
/* Class 선택 */
.blog-content
.post-body
.article-content

/* ID 선택 */
#main-content
#blogPost
#result

/* 복합 선택 */
div.content
article.post
section#main
```

### 자동 동기화 사용

1. Extension 팝업에서 **"자동 동기화"** 체크박스 활성화
2. CSS Selector 설정
3. 페이지의 해당 영역이 변경될 때마다 자동으로 Notion에 저장됨

> **팁**: 현재 프로젝트(`index.php`)에서 LLM 결과가 표시되면 자동으로 저장하려면:
> - CSS Selector: `#blogContent` 또는 `.prose`
> - 자동 동기화: ✅ 활성화

## 🔧 지원하는 HTML 요소

Extension은 다음 HTML 요소들을 Notion 블록으로 자동 변환합니다:

| HTML 요소 | Notion 블록 타입 |
|-----------|-----------------|
| `<h1>` | Heading 1 |
| `<h2>` | Heading 2 |
| `<h3>` | Heading 3 |
| `<p>` | Paragraph |
| `<img>` | Image (External) |
| `<ul>` + `<li>` | Bulleted List |
| `<ol>` + `<li>` | Numbered List |
| `<blockquote>` | Quote |
| `<code>`, `<pre>` | Code |
| `<a>` | Paragraph (링크 포함) |

## 📝 Notion Database 속성 매핑

Extension이 자동으로 설정하는 속성들:

```javascript
{
  "Name": "페이지 제목 (첫 번째 h1 또는 텍스트)",
  "Execution Time": "현재 시간 (ISO 8601)",
  "Date": "현재 날짜 (YYYY-MM-DD)",
  "Status": "Review needed",
  "Feedback": "" // 빈 값
}
```

## ⚠️ 주의사항

1. **API 키 보안**: 
   - Extension에 입력한 API Key는 `chrome.storage`에 저장됩니다
   - 개인 프로젝트나 내부 도구로 사용하세요
   - 민감한 정보는 저장하지 마세요

2. **Notion API 제한**:
   - Rich Text는 최대 2,000자까지 (자동으로 청크 분할)
   - 이미지는 External URL만 지원 (Base64 불가)
   - 너무 많은 블록을 한 번에 추가하면 실패할 수 있음

3. **CSS Selector**:
   - 정확한 Selector를 사용하세요
   - 브라우저 개발자 도구(F12)로 확인 가능
   - 존재하지 않는 Selector는 에러 발생

## 🐛 문제 해결

### "Notion API Error: unauthorized"
→ API Key가 잘못되었거나, Database에 Integration이 연결되지 않음

### "선택자에 해당하는 요소를 찾을 수 없습니다"
→ CSS Selector를 확인하세요. 개발자 도구(F12)에서 `document.querySelector('your-selector')` 테스트

### "변환할 콘텐츠가 없습니다"
→ 선택된 영역에 변환 가능한 HTML이 없음

### 자동 동기화가 작동하지 않음
→ 설정에서 "자동 동기화"가 활성화되어 있는지 확인

## 📚 개발 정보

### 파일 구조

```
notion-html-sync/
├── manifest.json              # Extension 설정
├── popup/
│   ├── popup.html            # 설정 UI
│   ├── popup.css             # 스타일
│   └── popup.js              # 로직
├── content/
│   ├── content.js            # 메인 Content Script
│   └── html-to-notion.js     # HTML 변환기
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
└── README.md
```

### 기술 스택

- Chrome Extension Manifest V3
- Vanilla JavaScript
- Notion API v2022-06-28
- MutationObserver (자동 동기화)

## 🤝 기여

버그 리포트나 기능 제안은 환영합니다!

## 📄 라이선스

MIT License

---

**Made with ❤️ for Notion users**
