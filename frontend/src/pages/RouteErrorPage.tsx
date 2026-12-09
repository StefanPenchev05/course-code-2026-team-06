import { Link } from 'react-router';

/** Shown if a page crashes, instead of a blank screen. */
export function RouteErrorPage() {
  return (
    <section className="page page--reading route-error" role="alert">
      <h1>Something went wrong</h1>
      <p>Please reload the page. If it keeps happening, tell the team what you were doing.</p>
      <p>
        <Link to="/" className="button button--primary">Go to the home page</Link>
      </p>
    </section>
  );
}
