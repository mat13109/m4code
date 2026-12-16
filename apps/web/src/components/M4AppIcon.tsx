import appIconUrl from "../../../../assets/prod/m4-web-apple-touch-180.png";

export function M4AppIcon(props: { readonly className?: string }) {
  return <img src={appIconUrl} alt="" className={props.className} />;
}
