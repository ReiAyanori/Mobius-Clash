# Mobius Clash — settings Islands design system

Only settings workspace / contextual dialogs. UI UX Pro Max design-system search: desktop utility, minimal spatial, density 8, motion 2, variance 2. Adapt its recommendation to local desktop colors and existing theme, not marketing dashboard chrome.

- Canvas / island / grouped surface: light #e4e8ee / #fff / #f5f6f8; dark #1b1e25 / #2b2e37 / #30343d. Text #20242b / #f0f1f4; supporting #5e6672 / #b6bdc9.
- Accent inherits app primary; states use low-saturation color mixes, visible 2px focus and clear disabled/loading semantics.
- Existing app typography retained: 16px section heading, 14px setting labels, 13px controls/navigation, 12px supporting copy; line height 1.5.
- Space 4, 8, 12, 16, 20px; radius 8/12/16; 46px setting rows; shadow only modal boundary.
- 140/180ms feedback, 180ms modal entry and 120ms exit; Reduced Motion disables movement. No new dependency.
- Left navigation island preserves all workspace routes and menu order/customization; right content island holds searchable categories with existing panels mounted so dialog registry works. Advanced settings are a separate category rather than hidden from search. Contextual settings dialogs preserve existing actions and semantics.
- Group rows together rather than each row as a card. Main console, particle and connection logic remain untouched.
