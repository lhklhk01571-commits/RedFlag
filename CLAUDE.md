# 저장소 메모

## 반백전 다섯채의 서재 (library/)
- 서재 아티팩트: https://claude.ai/artifact/GVeELZsvK7SaTm2MAoPqxV
  - capabilities: db(쓰기는 owner만), user, sample
- db 컬렉션 (사이트에서 바꾼 칸·책 정보는 **db가 원본**이다. `library/books.json`은 초기 시드일 뿐이다)
  - `shelves/{code}`: 칸(영역) `{code, name, color, order}`. 칸 이름은 여기서 읽는다(books의 `area` 문자열은 옛 값일 수 있다)
  - `books/{id}`: 책 정보, `areaCode`, `hasSummary`, `requested`, 뺀 책은 `removed: true`
  - `summaries/{id}`: `{md, chars, updatedAt}`
  - `marks/{id}`: 독서 기록. 사용자 데이터이므로 건드리지 않는다.
- 요약 규칙은 `library/tools/WRITING_GUIDE.md`, 검사기는 `node library/tools/check-summary.js <파일|폴더>`다.

## "서재 요약 요청 처리해줘"
사용자가 이렇게 말하면 요약이 없는 책을 같은 기준으로 채운다.
1. ToolSearch로 `ArtifactData`를 불러온다.
2. 위 아티팩트 URL의 `books`를 `query`로 읽는다(`where: [["hasSummary","==",false]]`, `limit: 1000`). `removed`가 true인 책은 건너뛴다. 각 문서의 `version`을 기록해 둔다. 칸 이름이 필요하면 `shelves`를 `list`로 읽는다.
3. 책마다 다음을 한다. 여러 권이면 영역별로 서브에이전트를 나눠도 된다.
   - WebSearch로 한국어판 서지(제목·저자·번역자·출판사)와 목차를 확인한다. 실존이 확인되지 않으면 쓰지 말고 사용자에게 보고한다.
   - `library/tools/WRITING_GUIDE.md` 규칙대로 `library/summaries/<id>.md`를 쓴다(4,500~5,500자, 7개 섹션, 평서체, 지어내지 않기).
   - `node library/tools/check-summary.js library/summaries/<id>.md`가 PASS일 때까지 고친다.
4. 업로드
   - `summaries/<id>`를 `set`한다: `{md, chars, updatedAt}`. chars는 공백 포함 문자 수다.
   - `books/<id>`는 `update`로 `hasSummary: true, requested: false, chars`를 쓴다. 2단계에서 기록한 version을 `if_version`으로 넘긴다.
   - 여러 권이면 `batch`로 묶는다(50건, 1MiB 이하).
5. 새 책이면 `library/books.json`에도 추가한다. 요약 파일과 함께 `claude/personal-book-library-1ybx23` 브랜치(또는 사용자가 지정한 브랜치)에 커밋·푸시한다.
6. 처리한 책, 글자 수, 확인하지 못한 서지·목차를 짧게 보고한다.
