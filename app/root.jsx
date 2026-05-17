import { Links, Meta, Outlet, Scripts, ScrollRestoration } from "react-router";

function installRemoveChildGuard() {
  /* eslint-disable no-undef */
  if (
    typeof window === "undefined" ||
    !window.Node ||
    window.__rewardLoopRemoveChildGuard
  ) {
    return;
  }

  window.__rewardLoopRemoveChildGuard = true;
  const originalRemoveChild = window.Node.prototype.removeChild;

  window.Node.prototype.removeChild = function rewardLoopRemoveChild(child) {
    if (child && child.parentNode !== this) {
      return child;
    }

    return originalRemoveChild.call(this, child);
  };
  /* eslint-enable no-undef */
}

installRemoveChildGuard();

export default function App() {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width,initial-scale=1" />
        <link rel="preconnect" href="https://cdn.shopify.com/" />
        <link
          rel="stylesheet"
          href="https://cdn.shopify.com/static/fonts/inter/v4/styles.css"
        />
        <Meta />
        <Links />
      </head>
      <body>
        <Outlet />
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}
