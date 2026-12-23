(() => {
  const { origin, validId, validPreview, readId, questionUrl } = MathGaoClassroomModel;
  const { detailStemSelector } = MathGaoAnswers;
  const omitted = 'script,style,link,template,iframe,object,embed,button,input,textarea,select,svg,annotation,annotation-xml,[hidden],[aria-hidden="true"],.exam-item__opt,.answer,.analysis,.answer-box,.mgq-question-actions,.mgq-answer-tools';
  const htmlTags = new Set('a b bk blockquote br caption col colgroup dd div dl dt em font h2 h3 h4 hr i img li ol p s small span strong sub sup table tbody td tfoot th thead tr u ul'.split(' '));
  const mathNamespace = 'http://www.w3.org/1998/Math/MathML';
  const mathTags = new Set('math mi mn mo mtext mspace mrow mfrac msub msup msubsup msqrt mroot mover munder munderover mtable mtr mtd mfenced mmultiscripts mprescripts none semantics'.split(' '));
  const length = /^(?:0|\d+(?:\.\d+)?(?:%|px))$/;

  function imageAddress(value, base) {
    if (!value?.trim()) return null;
    try {
      const url = new URL(value, base);
      return url.protocol === 'https:' && !url.username && !url.password && /(^|\.)(xkw\.com|zxxk\.com)$/.test(url.hostname)
        ? url.href : null;
    } catch { return null; }
  }

  function copyImage(source, image, base) {
    const url = [source.getAttribute('data-src'), source.getAttribute('data-original'), source.currentSrc, source.getAttribute('src')]
      .map(value => imageAddress(value, base)).find(Boolean);
    if (!url) return false;
    image.src = url;
    image.alt = source.getAttribute('alt') || '';
    image.decoding = 'async';
    if (/^\d+$/.test(source.getAttribute('width') || '')) image.width = Number(source.getAttribute('width'));
    if (length.test(source.style.width)) image.style.width = source.style.width;
    if (/\/Upload\/formula\//i.test(new URL(url).pathname)) {
      image.dataset.mgqFormula = '';
      const em = source.style.getPropertyValue('--mgq-image-width').trim();
      if (/^\d+(?:\.\d+)?em$/.test(em)) image.style.setProperty('--mgq-image-width', em);
      else {
        const width = parseFloat(image.style.width.endsWith('px') ? image.style.width : image.getAttribute('width'));
        if (width > 0) image.style.setProperty('--mgq-image-width', `${width / 14}em`);
      }
    }
    return true;
  }

  function copyFormatting(source, copy) {
    const { style } = source;
    if (!style) return;
    if (/^(?:left|center|right|justify)$/.test(style.textAlign)) copy.style.textAlign = style.textAlign;
    if (style.textDecorationLine.split(' ').includes('underline')) copy.style.textDecorationLine = 'underline';
    if (['bold', '700'].includes(style.fontWeight)) copy.style.fontWeight = 'bold';
    if (style.fontStyle === 'italic') copy.style.fontStyle = 'italic';
    if (!source.matches('table,td,th,col,colgroup')) return;
    for (const name of ['colspan', 'rowspan', 'span', 'border']) {
      const value = source.getAttribute(name);
      if (/^\d+$/.test(value || '')) copy.setAttribute(name, value);
    }
    if (style.tableLayout === 'fixed') copy.style.tableLayout = 'fixed';
    if (length.test(style.width)) copy.style.width = style.width;
    if (/^\d+px(?: \d+px){0,3}$/.test(style.borderWidth)) copy.style.borderWidth = style.borderWidth;
    if (/^(?:none|solid|dashed|dotted|double)(?: (?:none|solid|dashed|dotted|double)){0,3}$/.test(style.borderStyle)) {
      copy.style.borderStyle = style.borderStyle;
      copy.style.borderColor = 'currentColor';
    }
  }

  function clean(source, base) {
    // Create the snapshot in an inert template document so only displayed images are loaded.
    const doc = document.createElement('template').content.ownerDocument;
    const body = doc.createElement('div');

    function append(node, parent) {
      if (node.nodeType === Node.TEXT_NODE) {
        parent.append(doc.createTextNode(node.textContent));
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE || node.matches(omitted)) return;
      const style = node.isConnected ? getComputedStyle(node) : node.style;
      if (style?.display === 'none' || style?.visibility === 'hidden') return;

      const tag = node.localName;
      let copy = parent;
      if (node.namespaceURI === mathNamespace && mathTags.has(tag)) {
        copy = doc.createElementNS(mathNamespace, tag);
        const variant = node.getAttribute('mathvariant');
        if (variant && /^[a-z-]+$/.test(variant)) copy.setAttribute('mathvariant', variant);
        if (tag === 'math' && node.getAttribute('display') === 'block') copy.setAttribute('display', 'block');
      } else if (htmlTags.has(tag)) {
        copy = doc.createElement(tag === 'a' ? 'span' : tag);
        if (tag === 'img' && !copyImage(node, copy, base)) return;
        copyFormatting(node, copy);
      }
      if (copy !== parent) parent.append(copy);
      for (const child of node.childNodes) append(child, copy);
    }

    for (const node of source.childNodes) append(node, body);
    return body;
  }

  function snapshot(source, base = document.baseURI) {
    if (!source || source.closest(omitted) || source.style.display === 'none') return null;
    const body = clean(source, base);
    if (source.matches('.exam-item__cnt') && !source.matches(detailStemSelector)) {
      // The list puts the ordinal in the first non-empty text node.
      const first = [...body.childNodes].find(node => node.nodeType !== Node.TEXT_NODE || node.textContent.trim());
      if (first?.nodeType === Node.TEXT_NODE) first.textContent = first.textContent.replace(/^\s*\d+\s*[.．、]\s*/, '');
    }
    if (!body.textContent.trim() && !body.querySelector('img,math,bk')) return null;
    const html = body.innerHTML;
    return validPreview(html) ? html : null;
  }

  function restore(html) {
    const parsed = document.createElement('template');
    parsed.innerHTML = html;
    const body = clean(parsed.content, origin);
    body.className = 'question';
    for (const image of body.querySelectorAll('img[data-mgq-formula]')) {
      if (image.style.getPropertyValue('--mgq-image-width')) continue;
      image.addEventListener('load', () => {
        if (image.naturalWidth > 0) image.style.setProperty('--mgq-image-width', `${image.naturalWidth / 14}em`);
      }, { once: true });
    }
    return body;
  }

  function currentQuestion(id) {
    if (readId(location.href) === id) return document.querySelector(detailStemSelector);
    return document.getElementById(`quesdiv${id}`)?.querySelector(':scope > .exam-item__cnt');
  }

  async function load(id, signal) {
    if (!validId(id)) return null;
    const url = questionUrl(id);
    const response = await fetch(url, {
      credentials: 'same-origin', redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(10000)])
    });
    if (!response.ok) return null;
    const parsed = document.createElement('template');
    parsed.innerHTML = await response.text();
    return snapshot(parsed.content.querySelector(detailStemSelector), url);
  }

  globalThis.MathGaoClassroomPreview = { snapshot, restore, currentQuestion, load };
})();
