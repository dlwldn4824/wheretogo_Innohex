// 선 아이콘 (24x24, 1.75 선, currentColor). 이모지 대신 쓴다
const svg = (body, extra = '') => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra}>${body}</svg>`;

export const ICON = {
  ball: svg('<circle cx="12" cy="12" r="9"/><path d="M6.2 5.2c1.8 1.9 2.8 4.3 2.8 6.8s-1 4.9-2.8 6.8"/><path d="M17.8 5.2c-1.8 1.9-2.8 4.3-2.8 6.8s1 4.9 2.8 6.8"/><path d="M8 8.2l-1.6.6M8.8 11l-1.7.2M8.6 13.9l-1.6-.3M16 8.2l1.6.6M15.2 11l1.7.2M15.4 13.9l1.6-.3"/>'),
  clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  late: svg('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 1.5"/><path d="M5 3.5L2.5 6M19 3.5L21.5 6"/>'),
  wait: svg('<path d="M7 3h10M7 21h10"/><path d="M8 3c0 4 8 5 8 9s-8 5-8 9M16 3c0 4-8 5-8 9s8 5 8 9"/>'),
  quiet: svg('<path d="M5 4h3l2 5-2.5 1.5a11 11 0 0 0 6 6L15 14l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/><path d="M3 3l18 18"/>'),
  phone: svg('<path d="M5 4h3l2 5-2.5 1.5a11 11 0 0 0 6 6L15 14l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>'),
  bell: svg('<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>'),
  chat: svg('<path d="M4 5h16v11H9l-5 4z"/>'),
  news: svg('<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 9h8M8 12.5h8M8 16h5"/>'),
};

// 기분: 저장 값은 이모지 그대로, 화면에서는 선 얼굴로
const face = mouth => svg(`<circle cx="12" cy="12" r="9"/><path d="M9 10h.01M15 10h.01" stroke-width="2.6"/>${mouth}`);
export const MOOD_ICON = {
  '😡': svg('<circle cx="12" cy="12" r="9"/><path d="M7.5 8.5l3 1.2M16.5 8.5l-3 1.2"/><path d="M9 11.2h.01M15 11.2h.01" stroke-width="2.6"/><path d="M8.5 16.5c2-1.6 5-1.6 7 0"/>'),
  '😞': face('<path d="M8.5 16.5c2-1.8 5-1.8 7 0"/>'),
  '😐': face('<path d="M8.5 15.5h7"/>'),
  '🙂': face('<path d="M8.5 14.5c2 2 5 2 7 0"/>'),
  '😍': svg('<circle cx="12" cy="12" r="9"/><path d="M9 11.5l-1.7-1.6a1 1 0 0 1 1.7-1 1 1 0 0 1 1.7 1zM15 11.5l-1.7-1.6a1 1 0 0 1 1.7-1 1 1 0 0 1 1.7 1z" fill="currentColor" stroke-width="1"/><path d="M8 14.2h8c-.6 2.4-2.2 3.6-4 3.6s-3.4-1.2-4-3.6z"/>'),
};
export const MOOD_LABEL = { '😡': '화남', '😞': '속상', '😐': '그냥', '🙂': '좋음', '😍': '최고' };
export const moodIcon = m => MOOD_ICON[m] || '';
