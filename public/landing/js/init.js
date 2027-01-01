(function () {
  var d = document.documentElement;
  d.classList.add('lp-js');
  var q = window.location.search || '';
  if (/(?:^|[?&])reduce(?:=|&|$)/i.test(q)) d.classList.add('lp-reduce', 'lp-no-gl');
  if (/(?:^|[?&])nowebgl(?:=|&|$)/i.test(q)) d.classList.add('lp-nowebgl', 'lp-no-gl');
  if (/(?:^|[?&])mobile(?:=|&|$)/i.test(q)) d.classList.add('lp-mobile');
})();
