import Link from "next/link";

export default function NotFound() {
  return (
    <section className="sec sec-glow">
      <div className="wrap relative text-center">
        <p className="kicker justify-center">
          <span className="n">404</span> <span className="bar" /> Not here
        </p>
        <h1 className="h2 mt-6">
          This page <span className="grad">is not on the desk.</span>
        </h1>
        <Link href="/" className="btn btn-mag mt-10">
          Back home
        </Link>
      </div>
    </section>
  );
}
