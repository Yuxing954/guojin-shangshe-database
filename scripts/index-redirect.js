(() => {
  const key=location.hash.slice(1), query=location.search.slice(1);
  const target=SiteUI.route(key,query,false);
  if(target) location.replace(target);
  else if(key || new URLSearchParams(query).has('panelSector') || /(?:^|&)(?:metric|panelView|sector)=/.test(query))
    location.replace('industry.html'+location.search+location.hash);
})();