import { Fragment } from "react";

/** A parameter's name, broken after an underscore when it must wrap. */
export function ParamName({ name }: { name: string }) {
  return name.split("_").map((word, i) => (
    <Fragment key={i}>
      {i > 0 && (
        <>
          _<wbr />
        </>
      )}
      {word}
    </Fragment>
  ));
}
