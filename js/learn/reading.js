// Make the first table do double duty. A target in one row is already
// evidence for the next. Keep the full table available without scripting.
const table = document.querySelector('[data-prose] table');
if (table && table.rows[0].textContent.includes('What we give the model')) {
  const rows = [...table.tBodies[0].rows];
  const select = (index) => {
    rows.forEach((row,i) => {
      row.querySelector('button').setAttribute('aria-pressed', String(i === index));
      row.classList.toggle('also-given',i === index + 1);
    });
  };
  rows.forEach((row,i) => {
    const button = document.createElement('button');
    button.textContent = row.cells[1].textContent;
    button.type = 'button';
    button.title = 'Follow this word into the next prediction';
    button.addEventListener('click',()=>select(i));
    row.cells[1].replaceChildren(button);
    const given = row.cells[0];
    const split = given.textContent.lastIndexOf(' ') + 1;
    const word = document.createElement('span');
    word.textContent = given.textContent.slice(split);
    given.replaceChildren(given.textContent.slice(0,split),word);
  });
  table.classList.add('paired-words');
  select(2);
}
