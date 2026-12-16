import type { ColorValue } from "react-native";
import Svg, { Path } from "react-native-svg";
import { withUniwind } from "uniwind";

const ThemedPath = withUniwind(Path);

export function M4Wordmark(props: {
  readonly height: number;
  readonly color?: ColorValue;
  readonly colorClassName?: string;
}) {
  const aspectRatio = 103 / 54;
  return (
    <Svg
      accessibilityLabel="m4"
      height={props.height}
      width={props.height * aspectRatio}
      viewBox="13 36 103 54"
    >
      <ThemedPath
        d="M13 90V48H24V53C27 49 31 47 36 47C42 47 46 49 48 54C51 49 56 47 61 47C70 47 75 53 75 63V90H63V65C63 60 61 58 57 58C53 58 50 61 50 66V90H38V65C38 60 36 58 32 58C28 58 25 61 25 66V90ZM95 36H108L89 69H99V56H110V69H116V79H110V90H98V79H78V69Z"
        color={props.color}
        colorClassName={props.colorClassName}
        fill="currentColor"
      />
    </Svg>
  );
}
