# 반백전 다섯채의 서재

책 읽을 시간이 부족한 독자를 위한 개인 요약 서재다. 10개 영역에 10권씩, 모두 100권의 책을 고르고, 권당 4,500~5,500자로 요약했다. 서재는 claude.ai 아티팩트로 게시했다: https://claude.ai/artifact/GVeELZsvK7SaTm2MAoPqxV (비공개, 주인만 열람)

## 구성
| 경로 | 내용 |
|---|---|
| `profile.md` | 독자 프로필. 도서 선정과 요약의 기준 |
| `books.json` | 100권 목록: id, area, rank, title, author, why, 서지 확인 상태 |
| `summaries/<id>.md` | 권별 요약 (7개 섹션 고정) |
| `tools/WRITING_GUIDE.md` | 요약 작성 규칙 |
| `tools/check-summary.js` | 요약 형식 검사기: `node tools/check-summary.js summaries` |
| `tools/build-batches.js` | 아티팩트 db 업로드용 시드와 batch 묶음 생성 |
| `site/index.html` | 서재 아티팩트 페이지 (db·user·sample 기능 사용) |
| `dev/` | 가짜 db를 붙인 로컬 미리보기와 Playwright 점검 스크립트 |

## 서재 데이터 (아티팩트 db)
- `shelves/{code}`: 칸 이름·색·순서. 책장 탭의 [책장 관리]에서 추가·이름 변경·색·순서·삭제
- `books/{id}`: 책 정보, `hasSummary`, `requested`. 책 상세 시트의 '책 관리'에서 정보 수정·칸 이동·순서·빼기(되돌리기 가능)
- `summaries/{id}`: 요약 본문 `md`
- `marks/{id}`: 상태, 진도, 마지막 문단, 책갈피, 표시한 문장(문단·위치·종류·메모·완료), 메모
- 쓰기는 아티팩트 주인(owner)만 할 수 있다.

## 로컬 미리보기
```
node tools/build-batches.js
node dev/build-preview.js
cd dev && python3 -m http.server 8765
# http://localhost:8765/preview.html  (?reset=1 로 가짜 db 초기화, ?owner=0 로 읽기 전용 보기)
node dev/shots.js          # 데스크톱·모바일 스크린샷과 저장·복원 점검
node dev/shelves-test.js   # 책장 관리 시나리오 점검
```

## 새 요약 채우기
사이트의 [지금 바로 요약 만들기]를 누르거나, Claude Code에서 "서재 요약 요청 처리해줘"라고 한다. 처리 절차는 저장소 루트의 `CLAUDE.md`에 있다.
