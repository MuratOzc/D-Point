export const nameOf = (e: Element): string => {
  const text = (e.textContent || e.ariaLabel || '').replace(/\s+/g, ' ').trim().slice(0, 40), kind = [e.tagName.toLowerCase(), ...e.classList].join('.');
  return text ? `${kind} "${text}"` : `${kind}${e.id ? `#${e.id}` : ''}`;
};
