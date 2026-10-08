/**
 * Flat garment illustrations used for seeded donation photos so the prototype
 * ships with zero external image dependencies.
 */

function svgUrl(content: string, background: string): string {
  const markup = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300"><rect width="400" height="300" fill="${background}"/>${content}</svg>`
  return `data:image/svg+xml,${encodeURIComponent(markup)}`
}

const shirt = `
  <path d="M150 78 178 64c6 15 38 15 44 0l28 14 30 46-34 18v110H154V142l-34-18 30-46Z"
    fill="#fbf7ec" stroke="#233d2b" stroke-width="7" stroke-linejoin="round"/>
  <path d="M178 64c6 15 38 15 44 0" fill="none" stroke="#233d2b" stroke-width="7" stroke-linecap="round"/>
  <path d="M200 142v110" fill="none" stroke="#d9cba8" stroke-width="6"/>`

const stack = `
  <rect x="86" y="180" width="228" height="52" rx="12" fill="#233d2b"/>
  <rect x="98" y="132" width="204" height="50" rx="12" fill="#6d9370"/>
  <rect x="90" y="84" width="220" height="50" rx="12" fill="#fbf7ec" stroke="#d9cba8" stroke-width="4"/>
  <rect x="108" y="40" width="184" height="46" rx="12" fill="#b95c2e"/>
  <path d="M200 40v192" stroke="#101f15" stroke-opacity="0.12" stroke-width="10"/>`

const trousers = `
  <path d="M132 52h136l10 196h-56l-22-104-22 104h-56Z" fill="#fbf7ec" stroke="#233d2b" stroke-width="7" stroke-linejoin="round"/>
  <rect x="132" y="52" width="136" height="26" fill="#c0d2bd"/>
  <path d="M200 78v40" stroke="#233d2b" stroke-width="6" stroke-linecap="round"/>`

export const GARMENT_PHOTOS = {
  shirt: () => svgUrl(shirt, '#f5efe3'),
  stack: () => svgUrl(stack, '#eae0c9'),
  trousers: () => svgUrl(trousers, '#f5efe3'),
}
