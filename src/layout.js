// Shared page parts: header, footer and the shop settings the browser code reads.
const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export { esc };

export function clientConfig(profile, user) {
  return {
    profile: profile.name,
    title: profile.title,
    build: profile.build,
    currency: profile.currency,
    features: profile.features,
    cardTestId: profile.cardTestId,
    user: user ? { id: user.id, name: user.display_name, email: user.email, role: user.role } : null,
  };
}

export function header(profile, { user, cartCount, query = '' }) {
  const f = profile.features;
  const links = [];
  links.push('<a href="/products">Products</a>');
  if (f.assistant && user) links.push('<a href="/assistant">Assistant</a>');
  if (f.admin && user?.role === 'admin') links.push('<a href="/admin">Admin</a>');
  if (user) {
    if (f.myOrders) links.push('<a href="/orders">My orders</a>');
    links.push('<a href="/account">My account</a>');
    links.push('<button type="button" class="link-button" id="logout-button">Log out</button>');
  } else if (f.login) {
    links.push('<a href="/login">Login</a>');
  }
  links.push(`<a href="/cart" class="cart-link">Cart <span class="badge" data-testid="cart-count">${cartCount}</span></a>`);
  const ribbon = profile.ribbon ? `<div class="env-ribbon" role="note">${esc(profile.ribbon)}</div>` : '';
  const search = f.search
    ? `<form class="search" role="search" action="/search" method="get">
        <input type="search" name="q" aria-label="Search products" placeholder="Search" value="${esc(query)}" autocomplete="off">
        <button type="submit">Search</button>
      </form>`
    : '';
  return `<a class="skip-link" href="#main">Skip to main content</a>
${ribbon}<header class="site-header">
  <a class="brand" href="/">${esc(profile.title)}</a>
  ${search}
  <nav aria-label="Main">${links.join('\n    ')}</nav>
</header>`;
}

export function footer(profile) {
  const links = (profile.footerLinks || []).map(([href, text]) => `<a href="${href}">${esc(text)}</a>`).join(' · ');
  return `<footer class="site-footer">
  <p>${esc(profile.title)} · Build <span data-testid="build-number">${esc(profile.build)}</span>${profile.footerNote ? ` · ${esc(profile.footerNote)}` : ''}</p>
  ${links ? `<p class="footer-links">${links}</p>` : ''}
</footer>`;
}
