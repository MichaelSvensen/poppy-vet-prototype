/* Minimal runtime for exported Poppy Vet screens: state, {{holes}}, sc-if, sc-for, events. */
(function () {
  var HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;
  var WHOLE = /^\s*\{\{\s*([^}]+?)\s*\}\}\s*$/;

  function lookup(scope, path) {
    path = path.trim();
    if (path === 'true') return true;
    if (path === 'false') return false;
    if (path === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(path)) return Number(path);
    if (/^'.*'$/.test(path) || /^".*"$/.test(path)) return path.slice(1, -1);
    var parts = path.split('.');
    var v = scope;
    for (var i = 0; i < parts.length; i++) {
      if (v == null) return undefined;
      v = v[parts[i]];
    }
    return v;
  }

  function interp(str, scope) {
    var m = str.match(WHOLE);
    if (m) return { raw: true, v: lookup(scope, m[1]) };
    return {
      raw: false,
      v: str.replace(HOLE, function (_, p) {
        var v = lookup(scope, p);
        return v == null ? '' : String(v);
      })
    };
  }

  function renderNode(node, scope, out) {
    if (node.nodeType === 3) {
      var t = interp(node.nodeValue, scope);
      out.appendChild(document.createTextNode(t.raw ? (t.v == null ? '' : String(t.v)) : t.v));
      return;
    }
    if (node.nodeType !== 1) return;
    var tag = node.localName;
    if (tag === 'sc-if') {
      if (interp(node.getAttribute('value') || '', scope).v) {
        for (var i = 0; i < node.childNodes.length; i++) renderNode(node.childNodes[i], scope, out);
      }
      return;
    }
    if (tag === 'sc-for') {
      var list = interp(node.getAttribute('list') || '', scope).v || [];
      var as = node.getAttribute('as') || 'item';
      list.forEach(function (it, idx) {
        var s = Object.create(scope);
        s[as] = it;
        s.$index = idx;
        for (var j = 0; j < node.childNodes.length; j++) renderNode(node.childNodes[j], s, out);
      });
      return;
    }
    var el = document.createElementNS(node.namespaceURI, tag);
    for (var k = 0; k < node.attributes.length; k++) {
      var a = node.attributes[k];
      var name = a.name;
      if (name.indexOf('hint-') === 0) continue;
      if (/^on[a-z]+$/i.test(name)) {
        var fn = interp(a.value, scope).v;
        var evName = name.slice(2).toLowerCase();
        if (evName === 'change' && (tag === 'textarea' || (tag === 'input' && !/^(checkbox|radio)$/i.test(node.getAttribute('type') || '')))) evName = 'input';
        if (typeof fn === 'function') el.addEventListener(evName, fn);
        continue;
      }
      var r = interp(a.value, scope);
      if (r.raw) {
        if (name === 'checked') {
          el.checked = !!r.v;
          if (r.v) el.setAttribute('checked', 'checked');
        } else if (r.v === true) {
          el.setAttribute(name, '');
        } else if (r.v !== false && r.v != null) {
          el.setAttribute(name, String(r.v));
        }
      } else {
        el.setAttribute(name, r.v);
      }
    }
    for (var c = 0; c < node.childNodes.length; c++) renderNode(node.childNodes[c], scope, el);
    out.appendChild(el);
  }

  function DCLogic(props) {
    this.props = props || {};
    this.state = {};
  }
  DCLogic.prototype.setState = function (patch) {
    var p = typeof patch === 'function' ? patch(this.state) : patch;
    this.state = Object.assign({}, this.state, p);
    render();
  };
  DCLogic.prototype.forceUpdate = function () { render(); };
  window.DCLogic = DCLogic;

  var comp = null;
  function render() {
    var tpl = document.getElementById('dc-tpl');
    var root = document.getElementById('dc-root');
    var vals = comp.renderVals() || {};
    var ae = document.activeElement;
    var focusId = ae && ae.id;
    var pos = null;
    try { pos = ae && ae.selectionStart; } catch (e) { pos = null; }
    var frag = document.createDocumentFragment();
    for (var i = 0; i < tpl.content.childNodes.length; i++) renderNode(tpl.content.childNodes[i], vals, frag);
    root.replaceChildren(frag);
    if (focusId) {
      var n = document.getElementById(focusId);
      if (n) {
        n.focus();
        if (pos != null) { try { n.setSelectionRange(pos, pos); } catch (e) {} }
      }
    }
  }
  window.dcMount = function (Component) {
    comp = new Component({});
    render();
  };
})();
