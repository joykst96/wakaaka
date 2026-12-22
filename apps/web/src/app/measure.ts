// 위에 붙는 줄(머리줄, 탭 줄)의 실제 높이를 문서의 사용자 정의 속성으로 넘긴다(DESIGN 11절 "위에 붙는 줄").
// 높이가 글자 크기·밀도·확대에 따라 달라져서 CSS에 숫자로 적지 않는다. 기본값은 styles/components.css에 있다.

/** ref 콜백. 모듈 상수로 한 번만 만들어 쓴다(그릴 때마다 만들면 관찰을 매번 다시 건다) */
export const heightTo = (name: `--${string}`) => (el: HTMLElement | null) => {
  if (el === null) return undefined;
  const root = document.documentElement;
  const set = () => root.style.setProperty(name, `${el.getBoundingClientRect().height}px`);
  set();
  const ro = new ResizeObserver(set);
  ro.observe(el, { box: "border-box" });
  return () => {
    ro.disconnect();
    root.style.removeProperty(name);
  };
};
