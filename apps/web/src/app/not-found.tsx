// Global fallback for requests outside a locale segment.
export default function NotFound() {
  return (
    <html lang="en">
      <body style={{ fontFamily: 'system-ui', padding: 40 }}>
        <h1>Page not found</h1>
        <p><a href="/en">Go to the homepage</a></p>
      </body>
    </html>
  );
}
