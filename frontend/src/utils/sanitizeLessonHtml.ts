const allowedTags = new Set([
  "A",
  "B",
  "BLOCKQUOTE",
  "BR",
  "CODE",
  "DIV",
  "EM",
  "H2",
  "H3",
  "H4",
  "HR",
  "I",
  "IMG",
  "LI",
  "OL",
  "P",
  "PRE",
  "S",
  "STRONG",
  "TABLE",
  "TBODY",
  "TD",
  "TH",
  "THEAD",
  "TR",
  "U",
  "UL",
]);

const blockedTags = new Set([
  "IFRAME",
  "OBJECT",
  "SCRIPT",
  "STYLE",
  "SVG",
  "MATH",
  "VIDEO",
  "AUDIO",
]);

const sanitizeUrl = (value: string, isImage: boolean): string | null => {
  const url = value.trim();

  if (
    isImage &&
    /^data:image\/(?:png|jpeg|gif|webp);base64,[a-z0-9+/]+=*$/i.test(url)
  ) {
    return url;
  }

  try {
    const parsed = new URL(url, window.location.origin);
    const protocols = isImage ? ["http:", "https:"] : ["http:", "https:", "mailto:"];
    return protocols.includes(parsed.protocol) ? url : null;
  } catch {
    return null;
  }
};

const copySafeNode = (node: Node, parent: Node) => {
  if (node.nodeType === Node.TEXT_NODE) {
    parent.appendChild(node.cloneNode());
    return;
  }

  if (!(node instanceof HTMLElement)) return;

  if (blockedTags.has(node.tagName)) return;

  if (!allowedTags.has(node.tagName)) {
    node.childNodes.forEach((child) => copySafeNode(child, parent));
    return;
  }

  const safeElement = document.createElement(node.tagName.toLowerCase());

  if (node.tagName === "IMG") {
    const src = sanitizeUrl(node.getAttribute("src") || "", true);
    if (!src) return;
    safeElement.setAttribute("src", src);
  } else if (node.tagName === "A") {
    const href = sanitizeUrl(node.getAttribute("href") || "", false);
    if (href) safeElement.setAttribute("href", href);
  }

  for (const attribute of ["alt", "title"]) {
    const value = node.getAttribute(attribute);
    if (value && ["IMG", "A"].includes(node.tagName)) {
      safeElement.setAttribute(attribute, value.slice(0, 500));
    }
  }

  if (["TD", "TH"].includes(node.tagName)) {
    for (const attribute of ["colspan", "rowspan"]) {
      const value = node.getAttribute(attribute);
      if (value && /^\d{1,2}$/.test(value)) {
        safeElement.setAttribute(attribute, value);
      }
    }
  }

  node.childNodes.forEach((child) => copySafeNode(child, safeElement));
  parent.appendChild(safeElement);
};

export const sanitizeLessonHtml = (html: string): string => {
  const template = document.createElement("template");
  template.innerHTML = html;

  const safeContent = document.createElement("div");
  template.content.childNodes.forEach((node) => copySafeNode(node, safeContent));

  return safeContent.innerHTML;
};
