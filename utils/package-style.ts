/*
 * Which WeTravel trip a pricing package books.
 *
 * Package titles are free text in six languages ("Self Guided bike tour",
 * "Selbstgeführte Radreise", "Tour en bicicleta autoguiado", "Circuit à vélo
 * en liberté", "Zelfstandige fietstour"...), but every one names its style.
 * Self-guided is tested first because several self-guided titles also
 * contain the word for guided ("Self Guided", "Onbegeleide").
 */
const SELF_GUIDED =
  /self[\s-]*guided|selbstgef|autoguiad|sin gu[ií]a|en libert|en autonomie|onbegeleid|zelfstandig|zonder gids|sem guia/i;
const GUIDED =
  /guid|gef[üu]hrt|guiad|accompagn|begeleid|supported|begleitfahr|apoyo|assistance|ondersteuning/i;

export type PackageStyle = 'guided' | 'self' | 'unknown';

export function packageStyle(title = ''): PackageStyle {
  const clean = title.replace(/[#*\\]/g, ' ');
  if (SELF_GUIDED.test(clean)) return 'self';
  if (GUIDED.test(clean)) return 'guided';
  return 'unknown';
}
