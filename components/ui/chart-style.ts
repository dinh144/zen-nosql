export const CHART_THEMES = { light: "", dark: ".dark" } as const

type Theme = keyof typeof CHART_THEMES
type SeriesColors = { color?: string; theme?: Partial<Record<Theme, string>> }

export const isChartIdentifier = (value: string) => /^[A-Za-z_][A-Za-z0-9_-]*$/.test(value)

// A CSS keyword or simple numeric colour function. Declaration separators,
// URL functions, escapes, and nested functions are intentionally excluded.
const namedColors = new Set((
  "aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood " +
  "cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray " +
  "darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen " +
  "darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue " +
  "firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew " +
  "hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan " +
  "lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray " +
  "lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid " +
  "mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream " +
  "mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen " +
  "paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown " +
  "royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow " +
  "springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen " +
  "transparent currentcolor"
).split(" "))
const hexColor = /^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i
const colorVariable = /^var\(--[A-Za-z_][A-Za-z0-9_-]*\)$/
const numericColor = /^(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\((?:[\d,.%/+ -]|deg|grad|rad|turn)+\)$/i

function safeColor(value?: string) {
  const color = value?.trim()
  return color && (namedColors.has(color.toLowerCase()) || hexColor.test(color) ||
    colorVariable.test(color) || numericColor.test(color)) ? color : undefined
}

export function chartStyleText(id: string, config: Record<string, SeriesColors>) {
  if (!isChartIdentifier(id)) return ""
  const rules: string[] = []
  for (const theme of ["light", "dark"] as const) {
    const declarations: string[] = []
    for (const [key, series] of Object.entries(config)) {
      if (!isChartIdentifier(key)) continue
      const color = safeColor(series.theme?.[theme] ?? series.color)
      if (color) declarations.push(`  --color-${key}: ${color};`)
    }
    if (!declarations.length) continue
    const prefix = CHART_THEMES[theme]
    rules.push(`${prefix ? prefix + " " : ""}[data-chart=${id}] {\n${declarations.join("\n")}\n}`)
  }
  return rules.join("\n")
}
