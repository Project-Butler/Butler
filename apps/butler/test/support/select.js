import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

// 공용 드롭다운(Select)에서 항목 하나를 고른다. 칸 이름(aria-label · 라벨) 또는 칸 요소로 연 뒤 목록에서 이름이 맞는 항목을 누른다.
// 목록은 body 에 그려지므로(portal) 화면 전체에서 항목을 찾는다.
export const pickOption = async (trigger, optionName) => {
  const button = typeof trigger === 'string' || trigger instanceof RegExp ? screen.getByRole('button', { name: trigger }) : trigger;
  await userEvent.click(button);
  await userEvent.click(await screen.findByRole('option', { name: optionName }));
};

// 칸을 열어 목록의 항목 이름들을 돌려준 뒤 Esc 로 닫는다.
export const listOptionNames = async (trigger) => {
  const button = typeof trigger === 'string' || trigger instanceof RegExp ? screen.getByRole('button', { name: trigger }) : trigger;
  await userEvent.click(button);
  const listbox = await screen.findByRole('listbox');
  const names = within(listbox)
    .getAllByRole('option')
    .map((option) => option.textContent);
  await userEvent.keyboard('{Escape}');
  return names;
};
