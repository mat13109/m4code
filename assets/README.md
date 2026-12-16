# m4code icons

The production, nightly and development icons live in their respective `logo.svg` files. They use the same outlined m4 lettering, with mint, violet and blue accents to distinguish builds.

Run `vp run icons:export` to render the desktop, web, and iOS files with Sharp. Run `vp run icons:check` to verify the generated files. The Windows ICO includes 16, 24, 32, 48, 64, 128 and 256 pixel renditions.

For a new monogram, keep the matching foreground in the Apple Icon Composer projects, the monochrome wordmarks and the native notification marks in sync. Run `vp run icons:export:android` for the Android adaptive and notification icons.
