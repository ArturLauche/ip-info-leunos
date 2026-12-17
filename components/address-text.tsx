import { Fragment } from "react";

/** Allow wrapping between address groups without adding characters to copied text. */
export function AddressText({ value }: { value: string }) {
  const groups = value.match(/[^.:]+[.:]*|[.:]+/g) ?? [];
  return groups.map((group, index) => (
    <Fragment key={index}>
      {index > 0 && <wbr />}
      {group}
    </Fragment>
  ));
}
