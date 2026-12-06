import Link from "next/link";

// The size of every staff list page. One constant so the four lists and their checks agree.
export const PAGE_SIZE = 10;

// The pager under a staff list. `params` is the page's searchParams, so a filter or search
// survives paging; `page` in the URL is replaced, never duplicated.
export default function Pager({ path, params, page, total }) {
  if (total === 0) return null;
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const first = (page - 1) * PAGE_SIZE + 1;
  const last = Math.min(page * PAGE_SIZE, total);
  const href = (to) => {
    const sp = new URLSearchParams(params);
    if (to > 1) sp.set("page", String(to));
    else sp.delete("page");
    const qs = sp.toString();
    return qs ? `${path}?${qs}` : path;
  };

  return (
    <nav className="pager" aria-label="Pages">
      <p className="muted small">
        Showing {first}–{last} of {total}
      </p>
      <div className="row">
        {page > 1 && (
          <Link className="btn btn-secondary" href={href(page - 1)} rel="prev">
            Previous
          </Link>
        )}
        {page < lastPage && (
          <Link className="btn btn-secondary" href={href(page + 1)} rel="next">
            Next
          </Link>
        )}
      </div>
    </nav>
  );
}
