import Link from "next/link";
import { Public } from "@/components/ui";
export default function NotFound() {
  return (
    <Public>
      <div className="mx-auto max-w-lg px-4 pt-16">
        <h1>We could not find that page</h1>
        <p className="mt-3">
          The link may have been replaced, or you may not have access. If someone sent it to you, ask them for the current one.
        </p>
        <Link className="btn btn-primary mt-6" href="/">
          Go to the home page
        </Link>
      </div>
    </Public>
  );
}
