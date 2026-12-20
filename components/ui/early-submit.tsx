/**
 * Holds a click on Save that lands before the page's scripts have loaded (slow connections). Without this the browser
 * submits the form itself: the page reloads with the form's contents in the address bar and nothing is saved.
 * The held submit is sent again by useAdminAction once that form is ready. Only forms marked data-early-submit
 * (every useAdminAction form) and not yet marked data-ready are held. This runs while the page is still arriving.
 */
const SCRIPT = `(function(){var q=window.__earlySubmits=[];document.addEventListener("submit",function(e){var f=e.target;if(!(f instanceof HTMLFormElement)||!f.hasAttribute("data-early-submit")||f.hasAttribute("data-ready"))return;e.preventDefault();for(var i=q.length-1;i>=0;i--)if(q[i].form===f)q.splice(i,1);q.push({form:f,submitter:e.submitter||null})},true)})();`;

export function EarlySubmitScript() {
  return <script dangerouslySetInnerHTML={{ __html: SCRIPT }} />;
}
