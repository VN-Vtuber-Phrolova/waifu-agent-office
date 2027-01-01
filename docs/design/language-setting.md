# Language setting

Spec: [language-setting](../specs/language-setting.md). It is the first row under General in the [settings panel](settings-panel.md).

```
| Language         [Automatic   v] |
| Desktop notifications   [Enable] |

open:
                   +---------------+
                   | Automatic     |
                   | Tiếng Việt    |
                   | English       |
                   +---------------+
```

- It is a native `select` with a visible label. The browser supplies the arrow keys, type-ahead and the screen reader output, and the row keeps its height when more languages are added.
- "Automatic" is translated. Languages use their native name and carry a `lang` attribute, so a screen reader pronounces them correctly.
- 繁體中文 is a fourth option only for someone who already uses it.
- Choosing applies at once. The panel stays open and the focus stays on the setting.
- `L` goes to the next listed language, without Automatic. With two languages it switches between them.
- Keys pressed in the setting belong to it: `L` jumps to an option, and the arrow keys do not move the Boss.
- Help reads "L: next language".
