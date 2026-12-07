export const shift = (date, days) => new Date(Date.parse(date) + days * 86400000).toISOString().slice(0, 10);
export const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
export const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
export const weeks = Array.from({ length: 40 }, (_, i) => i + 1);
export function datesFor(due, old = {}, now = today()) {
    return Object.fromEntries(weeks.map(w => [w, old[w] && old[w] <= now ? old[w] : shift(due, w * 7 - 280)]));
}
export function forecast(periods) {
    const starts = [...new Set(periods.map(p => p.date))].sort().slice(-7);
    const lengths = starts.slice(1).map((date, i) => days(starts[i], date));
    if (lengths.length < 2 || lengths.some(n => n < 21 || n > 35) || Math.max(...lengths) - Math.min(...lengths) > 7)
        return;
    const next = shift(starts.at(-1), Math.round(lengths.reduce((a, b) => a + b, 0) / lengths.length));
    const middle = shift(next, -14);
    return { next, from: shift(middle, -5), to: shift(middle, 1), dueFrom: shift(middle, 261), dueTo: shift(middle, 267) };
}
export const bands = [
    [2, 'Pregnancy dating starts before fertilization. In a typical cycle an ovary prepares to release an egg.', 'There is no fetal sensory development during this dating interval.'],
    [4, 'After fertilization, the developing cell cluster attaches to the uterine lining.', 'The structures needed for sensory responses have yet to form.'],
    [7, 'Early tissue develops into the brain and spinal cord, and limb buds emerge.', 'Eye and ear structures begin forming. This stage describes anatomy.'],
    [8, 'Arms and legs lengthen, with early hands and feet taking shape.', 'Sensory structures continue developing. Sources do not establish a specific sensory response for this week.'],
    [10, 'Facial features become more defined, and the limbs develop joints and digits.', 'The outer ears take shape, and the eyelids develop.'],
    [14, 'Nails and tooth buds form, and the limbs become more defined.', 'Eyelids close during this stage. This is an anatomical milestone.'],
    [18, 'Bones harden, and fine hair begins to grow. Stretching and sucking motions emerge.', 'Hearing structures continue developing. Timing of measurable responses varies.'],
    [21, 'Movement increases, and swallowing emerges around this stage.', 'Hearing emerges during this period, with variation in timing.'],
    [22, 'Eyebrows and lashes appear and muscle development supports more movement.', 'Hearing continues developing. This source gives no separate hearing milestone for this week.'],
    [25, 'Bone marrow begins producing blood cells and the smaller airways develop.', 'Hearing structures and pathways continue maturing.'],
    [26, 'The lungs form air sacs and fingerprint patterns develop.', 'A loud sound can sometimes trigger a startle response.'],
    [30, 'The brain grows rapidly and the lungs begin making a substance that helps keep air sacs open.', 'The eyelids can open and close as the visual system develops.'],
    [34, 'Body fat increases. The lungs remain in development, alongside other organs.', 'Sensory systems continue maturing. Responses vary with developmental stage.'],
    [40, 'The fetus continues gaining weight and the organs continue maturing ahead of birth.', 'Sensory systems continue maturing near birth. The timing of individual responses varies.']
];
