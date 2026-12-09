import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <section className="page page--reading">
      <h1>Page not found</h1>
      <p>
        <Link to="/" className="button button--primary">Go to the home page</Link>
      </p>
    </section>
  );
}
