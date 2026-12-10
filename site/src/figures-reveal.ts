export function revealFigures(
	elements: Iterable<Element>,
	Observer = globalThis.IntersectionObserver,
) {
	if (!Observer) return;

	const observer = new Observer((entries) => {
		for (const { target, isIntersecting } of entries) {
			if (!isIntersecting) continue;
			target.classList.add('figures-arrived');
			observer.unobserve(target);
		}
	}, { threshold: 0.2 });

	for (const element of elements) observer.observe(element);
}
