(() => {
  const origin = 'https://zujuan.xkw.com';
  const marker = '#mathgao-classroom';
  const similarityPath = '/dialog/similarity';
  const similarityMarker = '#mathgao-classroom-similarity';
  const key = 'mathgaoClassroom';
  const validId = id => typeof id === 'string' && /^\d+$/.test(id);
  const validPreview = html => typeof html === 'string' && html.length > 0;

  function readId(address, classroomOnly = false) {
    const url = new URL(address);
    if (url.origin !== origin || (classroomOnly && url.hash !== marker)) return null;
    return /^\/2q(\d+)\.html$/.exec(url.pathname)?.[1] || null;
  }

  function questionUrl(id, teaching = false) {
    return `${origin}/2q${id}.html${teaching ? marker : ''}`;
  }

  function similarityUrl(id) {
    const query = new URLSearchParams({ bankId: '2', quesId: id, pageNo: '1', variantType: 'undefined' });
    return `${origin}${similarityPath}?${query}${similarityMarker}`;
  }

  function isClassroomSimilarity(url) {
    return url.origin === origin && url.pathname === similarityPath && url.hash === similarityMarker;
  }

  function readState(value) {
    const items = Array.isArray(value?.items) ? value.items : [];
    return { items, currentId: value?.currentId || null };
  }

  globalThis.MathGaoClassroomModel = { origin, key, validId, validPreview, readId, questionUrl, readState, similarityUrl, isClassroomSimilarity };
})();
