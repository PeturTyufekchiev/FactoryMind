// \0rolldown/runtime.js
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJSMin = (cb, mod) => () => (mod || (cb((mod = { exports: {} }).exports, mod, mod.exports), cb = null), mod.exports);
var __copyProps = (to, from, except, desc) => {
	if (from && typeof from === "object" || typeof from === "function") {
		for (let key of __getOwnPropNames(from)) if (!__hasOwnProp.call(to, key) && key !== except) {
			desc = __getOwnPropDesc(from, key);
			__defProp(to, key, {
				get: desc && desc.get && !desc.configurable ? desc.get : () => from[key],
				enumerable: !desc || desc.enumerable
			});
		}
	}
	return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(isNodeMode || !mod || !mod.__esModule || !__hasOwnProp.call(mod, "default") ? __defProp(target, "default", {
	value: mod,
	enumerable: true
}) : target, mod));
/* @license
Papa Parse
v5.7.2
https://github.com/mholt/PapaParse
License: MIT
*/
// src/domain/data.ts
var import_papaparse_min = /* @__PURE__ */ __toESM((/* @__PURE__ */ __commonJSMin(((exports, module, this$1) => {
	var define;
	((e, t) => {
		"function" == typeof define && define.amd ? define([], t) : "object" == typeof module && "undefined" != typeof exports ? module.exports = t() : e.Papa = t();
	})(this$1, function r() {
		var n = "undefined" != typeof self ? self : "undefined" != typeof window ? window : void 0 !== n ? n : {};
		var s = !n.document && !!n.postMessage, a = n.IS_PAPA_WORKER || !1, o = {}, h = 0, w = {};
		function q(e) {
			return 65279 === e.charCodeAt(0) ? e.slice(1) : e;
		}
		function u(e) {
			this._handle = null, this._finished = !1, this._completed = !1, this._halted = !1, this._input = null, this._baseIndex = 0, this._partialLine = "", this._rowCount = 0, this._start = 0, this._nextChunk = null, this.isFirstChunk = !0, this._completeResults = {
				data: [],
				errors: [],
				meta: {}
			}, function(e) {
				var t = E(e);
				t.chunkSize = parseInt(t.chunkSize), e.step || e.chunk || (t.chunkSize = null);
				this._handle = new i(t), (this._handle.streamer = this)._config = t;
			}.call(this, e), this.parseChunk = function(t, e) {
				var i = parseInt(this._config.skipFirstNLines) || 0;
				if (this.isFirstChunk && 0 < i) {
					let e = this._config.newline;
					e || (r = this._config.quoteChar || "\"", e = this._handle.guessLineEndings(t, r)), t = [...t.split(e).slice(i)].join(e);
				}
				this.isFirstChunk && U(this._config.beforeFirstChunk) && void 0 !== (r = this._config.beforeFirstChunk(t)) && (t = r), this.isFirstChunk = !1, this._halted = !1;
				var i = this._partialLine + t, r = (this._partialLine = "", this._handle.parse(i, this._baseIndex, !this._finished));
				if (!this._handle.paused() && !this._handle.aborted()) {
					t = r.meta.cursor, i = (this._finished || (this._partialLine = i.substring(t - this._baseIndex), this._baseIndex = t), r && r.data && (this._rowCount += r.data.length), this._finished || this._config.preview && this._rowCount >= this._config.preview);
					if (a) n.postMessage({
						results: r,
						workerId: w.WORKER_ID,
						finished: i
					});
					else if (U(this._config.chunk) && !e) {
						if (this._config.chunk(r, this._handle), this._handle.paused() || this._handle.aborted()) return void (this._halted = !0);
						this._completeResults = r = void 0;
					}
					return this._config.step || this._config.chunk || (this._completeResults.data = this._completeResults.data.concat(r.data), this._completeResults.errors = this._completeResults.errors.concat(r.errors), this._completeResults.meta = r.meta), this._completed || !i || !U(this._config.complete) || r && r.meta.aborted || (this._config.complete(this._completeResults, this._input), this._completed = !0), i || r && r.meta.paused || this._nextChunk(), r;
				}
				this._halted = !0;
			}, this._sendError = function(e) {
				U(this._config.error) ? this._config.error(e) : a && this._config.error && n.postMessage({
					workerId: w.WORKER_ID,
					error: e,
					finished: !1
				});
			};
		}
		function d(e) {
			var r;
			(e = e || {}).chunkSize || (e.chunkSize = w.RemoteChunkSize), u.call(this, e), this._nextChunk = s ? function() {
				this._readChunk(), this._chunkLoaded();
			} : function() {
				this._readChunk();
			}, this.stream = function(e) {
				this._input = e, this._nextChunk();
			}, this._readChunk = function() {
				if (this._finished) this._chunkLoaded();
				else {
					if (r = new XMLHttpRequest(), this._config.withCredentials && (r.withCredentials = this._config.withCredentials), s || (r.onload = m(this._chunkLoaded, this), r.onerror = m(this._chunkError, this)), r.ontimeout = m(this._chunkTimeout, this), r.open(this._config.downloadRequestBody ? "POST" : "GET", this._input, !s), this._config.downloadTimeout && !s && (r.timeout = this._config.downloadTimeout), this._config.downloadRequestHeaders) {
						var e, t = this._config.downloadRequestHeaders;
						for (e in t) r.setRequestHeader(e, t[e]);
					}
					var i;
					this._config.chunkSize && (i = this._start + this._config.chunkSize - 1, r.setRequestHeader("Range", "bytes=" + this._start + "-" + i));
					try {
						r.send(this._config.downloadRequestBody);
					} catch (e) {
						this._chunkError(e.message);
					}
					s && 0 === r.status && this._chunkError();
				}
			}, this._chunkLoaded = function() {
				4 === r.readyState && (r.status < 200 || 400 <= r.status ? this._chunkError() : (this._start += this._config.chunkSize || r.responseText.length, this._finished = !this._config.chunkSize || this._start >= ((e) => null !== (e = e.getResponseHeader("Content-Range")) ? parseInt(e.substring(e.lastIndexOf("/") + 1)) : -1)(r), this.parseChunk(r.responseText)));
			}, this._chunkError = function(e) {
				e = r.statusText || e;
				this._sendError(new Error(e));
			}, this._chunkTimeout = function() {
				this._chunkError("Request timed out after " + this._config.downloadTimeout + "ms");
			};
		}
		function l(e) {
			(e = e || {}).chunkSize || (e.chunkSize = w.LocalChunkSize), u.call(this, e);
			var i, r, n = "undefined" != typeof FileReader;
			this.stream = function(e) {
				this._input = e, r = e.slice || e.webkitSlice || e.mozSlice, n ? ((i = new FileReader()).onload = m(this._chunkLoaded, this), i.onerror = m(this._chunkError, this)) : i = new FileReaderSync(), this._nextChunk();
			}, this._nextChunk = function() {
				this._finished || this._config.preview && !(this._rowCount < this._config.preview) || this._readChunk();
			}, this._readChunk = function() {
				var e = this._input, t = (this._config.chunkSize && (t = Math.min(this._start + this._config.chunkSize, this._input.size), e = r.call(e, this._start, t)), i.readAsText(e, this._config.encoding));
				n || this._chunkLoaded({ target: { result: t } });
			}, this._chunkLoaded = function(e) {
				this._start += this._config.chunkSize, this._finished = !this._config.chunkSize || this._start >= this._input.size, this.parseChunk(e.target.result);
			}, this._chunkError = function() {
				this._sendError(i.error);
			};
		}
		function f(e) {
			var i;
			u.call(this, e = e || {}), this.stream = function(e) {
				return i = e, this._nextChunk();
			}, this._nextChunk = function() {
				var e, t;
				if (!this._finished) return e = this._config.chunkSize, i = e ? (t = i.substring(0, e), i.substring(e)) : (t = i, ""), this._finished = !i, this.parseChunk(t);
			};
		}
		function c(e) {
			u.call(this, e = e || {});
			var t = [], i = !0, r = !1;
			this.pause = function() {
				u.prototype.pause.apply(this, arguments), this._input.pause();
			}, this.resume = function() {
				u.prototype.resume.apply(this, arguments), this._input.resume();
			}, this.stream = function(e) {
				this._input = e, this._input.on("data", this._streamData), this._input.on("end", this._streamEnd), this._input.on("error", this._streamError);
			}, this._checkIsFinished = function() {
				r && 1 === t.length && (this._finished = !0);
			}, this._nextChunk = function() {
				this._checkIsFinished(), t.length ? this.parseChunk(t.shift()) : i = !0;
			}, this._streamData = m(function(e) {
				try {
					t.push("string" == typeof e ? e : e.toString(this._config.encoding)), i && (i = !1, this._checkIsFinished(), this.parseChunk(t.shift()));
				} catch (e) {
					this._streamError(e);
				}
			}, this), this._streamError = m(function(e) {
				this._streamCleanUp(), this._sendError(e);
			}, this), this._streamEnd = m(function() {
				this._streamCleanUp(), r = !0, this._streamData("");
			}, this), this._streamCleanUp = m(function() {
				this._input.removeListener("data", this._streamData), this._input.removeListener("end", this._streamEnd), this._input.removeListener("error", this._streamError);
			}, this);
		}
		function i(m) {
			var n, s, a, t, o = Math.pow(2, 53), h = -o, u = /^\s*-?(\d+\.?|\.\d+|\d+\.\d+)([eE][-+]?\d+)?\s*$/, d = /^((\d{4}-[01]\d-[0-3]\dT[0-2]\d:[0-5]\d:[0-5]\d\.\d+([+-][0-2]\d:[0-5]\d|Z))|(\d{4}-[01]\d-[0-3]\dT[0-2]\d:[0-5]\d:[0-5]\d([+-][0-2]\d:[0-5]\d|Z))|(\d{4}-[01]\d-[0-3]\dT[0-2]\d:[0-5]\d([+-][0-2]\d:[0-5]\d|Z)))$/, i = this, r = 0, l = 0, f = !1, e = !1, c = [], p = {
				data: [],
				errors: [],
				meta: {}
			};
			function y(e) {
				return "greedy" === m.skipEmptyLines ? "" === e.join("").trim() : 1 === e.length && 0 === e[0].length;
			}
			function _() {
				if (p && a && (k("Delimiter", "UndetectableDelimiter", "Unable to auto-detect delimiting character; defaulted to '" + w.DefaultDelimiter + "'"), a = !1), m.skipEmptyLines && (p.data = p.data.filter(function(e) {
					return !y(e);
				})), g()) {
					if (p) if (Array.isArray(p.data[0])) {
						for (var e = 0; g() && e < p.data.length; e++) p.data[e].forEach(t);
						p.data.splice(0, 1);
					} else p.data.forEach(t);
					function t(e) {
						c.push(e);
					}
				}
				function i(e, t) {
					for (var i = m.header ? {} : [], r = 0; r < e.length; r++) {
						var n = r, s = e[r], s = ((e, t) => ((e) => (m.dynamicTypingFunction && void 0 === m.dynamicTyping[e] && (m.dynamicTyping[e] = m.dynamicTypingFunction(e)), !0 === (m.dynamicTyping[e] || m.dynamicTyping)))(e) ? "true" === t || "TRUE" === t || "false" !== t && "FALSE" !== t && (((e) => {
							if (u.test(e)) {
								e = parseFloat(e);
								if (h < e && e < o) return 1;
							}
						})(t) ? parseFloat(t) : d.test(t) ? new Date(t) : "" === t ? null : t) : t)(n = m.header ? r >= c.length ? "__parsed_extra" : c[r] : n, s = m.transform ? m.transform(s, n) : s);
						"__parsed_extra" === n ? (i[n] = i[n] || [], i[n].push(s)) : i[n] = s;
					}
					return m.header && (r > c.length ? k("FieldMismatch", "TooManyFields", "Too many fields: expected " + c.length + " fields but parsed " + r, l + t) : r < c.length && k("FieldMismatch", "TooFewFields", "Too few fields: expected " + c.length + " fields but parsed " + r, l + t)), i;
				}
				var r;
				p && (m.header || m.dynamicTyping || m.transform) && (r = 1, !p.data.length || Array.isArray(p.data[0]) ? (p.data = p.data.map(i), r = p.data.length) : p.data = i(p.data, 0), m.header && p.meta && (p.meta.fields = c), l += r);
			}
			function g() {
				return m.header && 0 === c.length;
			}
			function k(e, t, i, r) {
				e = {
					type: e,
					code: t,
					message: i
				};
				void 0 !== r && (e.row = r), p.errors.push(e);
			}
			U(m.step) && (t = m.step, m.step = function(e) {
				p = e, g() ? _() : (_(), 0 !== p.data.length && (r += e.data.length, m.preview && r > m.preview ? s.abort() : (p.data = p.data[0], t(p, i))));
			}), this.parse = function(e, t, i) {
				var r = m.quoteChar || "\"", r = (m.newline || (m.newline = this.guessLineEndings(e, r)), a = !1, m.delimiter ? U(m.delimiter) && (m.delimiter = m.delimiter(e), p.meta.delimiter = m.delimiter) : ((r = ((e, t, i, r, n) => {
					var s, a, o, h;
					n = n || [
						",",
						"	",
						"|",
						";",
						w.RECORD_SEP,
						w.UNIT_SEP
					];
					for (var u = 0; u < n.length; u++) {
						for (var d, l = n[u], f = 0, c = 0, p = 0, _ = (o = void 0, new b({
							comments: r,
							delimiter: l,
							newline: t,
							preview: 10
						}).parse(e)), g = 0; g < _.data.length; g++) i && y(_.data[g]) ? p++ : (d = _.data[g].length, c += d, void 0 === o ? o = d : 0 < d && (f += Math.abs(d - o), o = d));
						0 < _.data.length && (c /= _.data.length - p), 1.99 < c && (void 0 === a || f < a || f === a && h < c) && (a = f, s = l, h = c);
					}
					return {
						successful: !!(m.delimiter = s),
						bestDelimiter: s
					};
				})(e, m.newline, m.skipEmptyLines, m.comments, m.delimitersToGuess)).successful ? m.delimiter = r.bestDelimiter : (a = !0, m.delimiter = w.DefaultDelimiter), p.meta.delimiter = m.delimiter), E(m));
				return r.header = g(), m.preview && m.header && r.preview++, n = e, s = new b(r), p = s.parse(n, t, i), _(), f ? { meta: { paused: !0 } } : p || { meta: { paused: !1 } };
			}, this.paused = function() {
				return f;
			}, this.pause = function() {
				f = !0, s.abort(), n = U(m.chunk) ? "" : n.substring(s.getCharIndex());
			}, this.resume = function() {
				i.streamer._halted ? (f = !1, i.streamer.parseChunk(n, !0)) : setTimeout(i.resume, 3);
			}, this.aborted = function() {
				return e;
			}, this.abort = function() {
				e = !0, s.abort(), p.meta.aborted = !0, U(m.complete) && m.complete(p), n = "";
			}, this.guessLineEndings = function(e, t) {
				e = e.substring(0, 1048576);
				var t = new RegExp(P(t) + "([^]*?)" + P(t), "gm"), i = (e = e.replace(t, "")).split("\r"), t = e.split("\n"), e = 1 < t.length && t[0].length < i[0].length;
				if (1 === i.length || e) return "\n";
				for (var r = 0, n = 0; n < i.length; n++) "\n" === i[n][0] && r++;
				return r >= i.length / 2 ? "\r\n" : "\r";
			};
		}
		function P(e) {
			return e.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		}
		function b(C) {
			var S = (C = C || {}).delimiter, O = C.newline, x = C.comments, T = C.step, I = C.preview, A = C.fastMode, D = null, L = !1, F = null == C.quoteChar ? "\"" : C.quoteChar, z = F;
			if (void 0 !== C.escapeChar && (z = C.escapeChar), ("string" != typeof S || "" === S || -1 < w.BAD_DELIMITERS.indexOf(S)) && (S = ","), x === S) throw new Error("Comment character same as delimiter");
			!0 === x ? x = "#" : ("string" != typeof x || -1 < w.BAD_DELIMITERS.indexOf(x)) && (x = !1), "\n" !== O && "\r" !== O && "\r\n" !== O && (O = "\n");
			var M = 0, j = !1;
			this.parse = function(i, t, r) {
				if ("string" != typeof i) throw new Error("Input must be a string");
				var n = i.length, e = S.length, s = O.length, a = x.length, o = U(T), h = [], u = [], d = [], l = M = 0;
				if (!i) return v();
				if (A || !1 !== A && -1 === i.indexOf(F)) {
					for (var f = i.split(O), c = 0; c < f.length; c++) {
						if (d = f[c], M += d.length, c !== f.length - 1) M += O.length;
						else if (r) return v();
						if (!x || d.substring(0, a) !== x) {
							if (o) {
								if (h = [], k(d.split(S)), R(), j) return v();
							} else k(d.split(S));
							if (I && I <= c) return h = h.slice(0, I), v(!0);
						}
					}
					return v();
				}
				for (var p = i.indexOf(S, M), _ = i.indexOf(O, M), g = new RegExp(P(z) + P(F), "g"), m = i.indexOf(F, M);;) if (i[M] === F) for (m = M, M++;;) {
					if (-1 === (m = i.indexOf(F, m + 1))) return r || u.push({
						type: "Quotes",
						code: "MissingQuotes",
						message: "Quoted field unterminated",
						row: h.length,
						index: M
					}), b();
					if (m === n - 1) return b(i.substring(M, m).replace(g, F));
					if (F === z && i[m + 1] === z) m++;
					else if (F === z || 0 === m || i[m - 1] !== z) {
						-1 !== p && p < m + 1 && (p = i.indexOf(S, m + 1));
						var y = w(-1 === (_ = -1 !== _ && _ < m + 1 ? i.indexOf(O, m + 1) : _) ? p : Math.min(p, _));
						if (i.substr(m + 1 + y, e) === S) {
							d.push(i.substring(M, m).replace(g, F)), i[M = m + 1 + y + e] !== F && (m = i.indexOf(F, M)), -1 !== p && p < M && (p = i.indexOf(S, M)), -1 !== _ && _ < M && (_ = i.indexOf(O, M));
							break;
						}
						y = w(_);
						if (i.substring(m + 1 + y, m + 1 + y + s) === O) {
							if (d.push(i.substring(M, m).replace(g, F)), E(m + 1 + y + s), -1 !== p && p < M && (p = i.indexOf(S, M)), m = i.indexOf(F, M), o && (R(), j)) return v();
							if (I && h.length >= I) return v(!0);
							break;
						}
						u.push({
							type: "Quotes",
							code: "InvalidQuotes",
							message: "Trailing quote on quoted field is malformed",
							row: h.length,
							index: M
						}), m++;
					}
				}
				else if (x && 0 === d.length && i.substring(M, M + a) === x) {
					if (-1 === _) return v();
					M = _ + s, _ = i.indexOf(O, M), -1 !== p && p < M && (p = i.indexOf(S, M));
				} else if (-1 !== p && (p < _ || -1 === _)) d.push(i.substring(M, p)), M = p + e, p = i.indexOf(S, M);
				else {
					if (-1 === _) break;
					if (d.push(i.substring(M, _)), E(_ + s), o && (R(), j)) return v();
					if (I && h.length >= I) return v(!0);
				}
				return b();
				function k(e) {
					h.push(e), l = M;
				}
				function w(e) {
					var t = 0;
					return t = -1 !== e && (e = i.substring(m + 1, e)) && "" === e.trimStart() ? e.length : t;
				}
				function b(e) {
					return r || (void 0 === e && (e = i.substring(M)), d.push(e), M = n, k(d), o && R()), v();
				}
				function E(e) {
					M = e, k(d), d = [], _ = i.indexOf(O, M);
				}
				function v(e) {
					if (C.header && !t && h.length && !L) {
						var s = h[0], a = Object.create(null), o = new Set(s);
						let n = !1;
						for (let r = 0; r < s.length; r++) {
							let i = q(s[r]);
							if (a[i = U(C.transformHeader) ? C.transformHeader(i, r) : i]) {
								let e, t = a[i];
								for (; e = i + "_" + t, t++, o.has(e););
								o.add(e), s[r] = e, a[i] = t, n = !0, (D = null === D ? {} : D)[e] = i;
							} else a[i] = 1, s[r] = i;
							o.add(i);
						}
						n && console.warn("Duplicate headers found and renamed."), L = !0;
					}
					return {
						data: h,
						errors: u,
						meta: {
							delimiter: S,
							linebreak: O,
							aborted: j,
							truncated: !!e,
							cursor: l + (t || 0),
							renamedHeaders: D
						}
					};
				}
				function R() {
					T(v()), h = [], u = [];
				}
			}, this.abort = function() {
				j = !0;
			}, this.getCharIndex = function() {
				return M;
			};
		}
		function p(e) {
			var t = e.data, i = o[t.workerId], r = !1;
			if (t.error) i.userError(t.error, t.file);
			else if (t.results && t.results.data) {
				var n = {
					abort: function() {
						r = !0, _(t.workerId, {
							data: [],
							errors: [],
							meta: { aborted: !0 }
						});
					},
					pause: g,
					resume: g
				};
				if (U(i.userStep)) {
					for (var s = 0; s < t.results.data.length && (i.userStep({
						data: t.results.data[s],
						errors: t.results.errors,
						meta: t.results.meta
					}, n), !r); s++);
					delete t.results;
				} else U(i.userChunk) && (i.userChunk(t.results, n, t.file), delete t.results);
			}
			t.finished && !r && _(t.workerId, t.results);
		}
		function _(e, t) {
			var i = o[e];
			U(i.userComplete) && i.userComplete(t), i.terminate(), delete o[e];
		}
		function g() {
			throw new Error("Not implemented.");
		}
		function E(e) {
			if ("object" != typeof e || null === e) return e;
			var t, i = Array.isArray(e) ? [] : {};
			for (t in e) i[t] = E(e[t]);
			return i;
		}
		function m(e, t) {
			return function() {
				e.apply(t, arguments);
			};
		}
		function U(e) {
			return "function" == typeof e;
		}
		return w.parse = function(e, t) {
			var i = (t = t || {}).dynamicTyping || !1;
			U(i) && (t.dynamicTypingFunction = i, i = {});
			if (t.dynamicTyping = i, t.transform = !!U(t.transform) && t.transform, void 0 !== t.downloadTimeout) {
				var i = parseInt(t.downloadTimeout);
				if (isNaN(i)) throw new Error("Config downloadTimeout value (" + t.downloadTimeout + ") not parsable by parseInt(val).");
				t.downloadTimeout = i;
			}
			if (!t.worker || !w.WORKERS_SUPPORTED) return i = null, w.NODE_STREAM_INPUT, "string" == typeof e ? (e = q(e), i = new (t.download ? d : f)(t)) : !0 === e.readable && U(e.read) && U(e.on) ? i = new c(t) : (n.File && e instanceof File || e instanceof Object) && (i = new l(t)), i.stream(e);
			(i = (() => {
				var e;
				return !!w.WORKERS_SUPPORTED && (e = (() => {
					var e = n.URL || n.webkitURL || null, t = r.toString();
					return w.BLOB_URL || (w.BLOB_URL = e.createObjectURL(new Blob([
						"var global = (function() { if (typeof self !== 'undefined') { return self; } if (typeof window !== 'undefined') { return window; } if (typeof global !== 'undefined') { return global; } return {}; })(); global.IS_PAPA_WORKER=true; ",
						"(",
						t,
						")();"
					], { type: "text/javascript" })));
				})(), (e = new n.Worker(e)).onmessage = p, e.id = h++, o[e.id] = e);
			})()).userStep = t.step, i.userChunk = t.chunk, i.userComplete = t.complete, i.userError = t.error, t.step = U(t.step), t.chunk = U(t.chunk), t.complete = U(t.complete), t.error = U(t.error), delete t.worker, i.postMessage({
				input: e,
				config: t,
				workerId: i.id
			});
		}, w.unparse = function(e, t) {
			var s = !1, g = !0, m = ",", y = "\r\n", a = "\"", o = a + a, i = !1, r = null, h = !1, u = ((() => {
				if ("object" == typeof t) {
					if ("string" != typeof t.delimiter || w.BAD_DELIMITERS.filter(function(e) {
						return -1 !== t.delimiter.indexOf(e);
					}).length || (m = t.delimiter), "boolean" != typeof t.quotes && "function" != typeof t.quotes && !Array.isArray(t.quotes) || (s = t.quotes), "boolean" != typeof t.skipEmptyLines && "string" != typeof t.skipEmptyLines || (i = t.skipEmptyLines), "string" == typeof t.newline && (y = t.newline), "string" == typeof t.quoteChar && (a = t.quoteChar, o = a + a), "boolean" == typeof t.header && (g = t.header), Array.isArray(t.columns)) {
						if (0 === t.columns.length) throw new Error("Option columns is empty");
						r = t.columns;
					}
					void 0 !== t.escapeChar && (o = t.escapeChar + a), t.escapeFormulae instanceof RegExp ? h = t.escapeFormulae : "boolean" == typeof t.escapeFormulae && t.escapeFormulae && (h = /^[=+\-@\t\r].*$/);
				}
			})(), new RegExp(P(a), "g"));
			"string" == typeof e && (e = JSON.parse(e));
			if (Array.isArray(e)) {
				if (!e.length) return n(r, e, i);
				if (Array.isArray(e[0])) return n(null, e, i);
				if ("object" == typeof e[0]) return n(r || Object.keys(e[0]), e, i);
			} else if ("object" == typeof e) return "string" == typeof e.data && (e.data = JSON.parse(e.data)), Array.isArray(e.data) && (e.fields || (e.fields = e.meta && e.meta.fields || r), e.fields || (e.fields = Array.isArray(e.data[0]) ? e.fields : "object" == typeof e.data[0] ? Object.keys(e.data[0]) : []), Array.isArray(e.data[0]) || "object" == typeof e.data[0] || (e.data = [e.data])), n(e.fields || [], e.data || [], i);
			throw new Error("Unable to serialize unrecognized input");
			function n(e, t, i) {
				var r = "", n = ("string" == typeof e && (e = JSON.parse(e)), "string" == typeof t && (t = JSON.parse(t)), Array.isArray(e) && 0 < e.length), s = !Array.isArray(t[0]);
				if (n && g) {
					for (var a = 0; a < e.length; a++) 0 < a && (r += m), r += k(e[a], a);
					0 < t.length && (r += y);
				}
				for (var o = 0; o < t.length; o++) {
					var h = (n ? e : t[o]).length, u = !1, d = n ? 0 === Object.keys(t[o]).length : 0 === t[o].length;
					if (i && !n && (u = "greedy" === i ? "" === t[o].join("").trim() : 1 === t[o].length && (null == t[o][0] || 0 === t[o][0].length)), "greedy" === i && n) {
						for (var l = [], f = 0; f < h; f++) {
							var c = s ? e[f] : f;
							l.push(t[o][c]);
						}
						u = "" === l.join("").trim();
					}
					if (!u) {
						for (var p = 0; p < h; p++) {
							0 < p && !d && (r += m);
							var _ = n && s ? e[p] : p;
							r += k(t[o][_], p);
						}
						o < t.length - 1 && (!i || 0 < h && !d) && (r += y);
					}
				}
				return r;
			}
			function k(e, t) {
				var i, r, n;
				return null == e ? "" : e.constructor === Date ? isNaN(e.getTime()) ? "" : e.toISOString() : (n = !1, i = e.toString(), h && "number" != typeof e && "bigint" != typeof e && "boolean" != typeof e && h.test(i) && (e = i = "'" + i, n = !0), r = i.replace(u, o), (n = n || !0 === s || "function" == typeof s && s(e, t) || Array.isArray(s) && s[t] || ((e, t) => {
					for (var i = 0; i < t.length; i++) if (-1 < e.indexOf(t[i])) return !0;
					return !1;
				})(r, w.BAD_DELIMITERS) || -1 < r.indexOf(m) || -1 < i.indexOf(a) || " " === r.charAt(0) || " " === r.charAt(r.length - 1)) ? a + r + a : r);
			}
		}, w.RECORD_SEP = String.fromCharCode(30), w.UNIT_SEP = String.fromCharCode(31), w.BYTE_ORDER_MARK = "﻿", w.BAD_DELIMITERS = [
			"\r",
			"\n",
			"\"",
			w.BYTE_ORDER_MARK
		], w.WORKERS_SUPPORTED = !s && !!n.Worker, w.NODE_STREAM_INPUT = 1, w.LocalChunkSize = 0xa00000, w.RemoteChunkSize = 5242880, w.DefaultDelimiter = ",", w.Parser = b, w.ParserHandle = i, w.NetworkStreamer = d, w.FileStreamer = l, w.StringStreamer = f, w.ReadableStreamStreamer = c, a && (n.onmessage = function(e) {
			e = e.data;
			void 0 === w.WORKER_ID && e && (w.WORKER_ID = e.workerId);
			"string" == typeof e.input ? n.postMessage({
				workerId: w.WORKER_ID,
				results: w.parse(e.input, e.config),
				finished: !0
			}) : (n.File && e.input instanceof File || e.input instanceof Object) && (e = w.parse(e.input, e.config)) && n.postMessage({
				workerId: w.WORKER_ID,
				results: e,
				finished: !0
			});
		}), (d.prototype = Object.create(u.prototype)).constructor = d, (l.prototype = Object.create(u.prototype)).constructor = l, (f.prototype = Object.create(f.prototype)).constructor = f, (c.prototype = Object.create(u.prototype)).constructor = c, w;
	});
})))(), 1);
var oeeAliases = {
	date: ["shiftDate"],
	oee: ["OEE"],
	availability: ["Availability"],
	performance: ["Performance"],
	quality: ["Quality"],
	goodSeconds: ["Sumof goodProductionTimeSec", "Sum of goodProdction"],
	slowSeconds: ["Sum of slowProductionTimeSec", "Sum of slowProduction"],
	plannedSeconds: ["Sumof plannedTime", "Sum of plannedTime"],
	idealQuantity: ["Sumof idealProductionQuantity", "Sum of idealQty"],
	plannedStopSeconds: ["Sum of plannedStopsTimeSec"],
	unplannedStopSeconds: ["Sum of unplannedStopsTimeSec"],
	goodQuantity: ["Sum of goodQty"],
	totalQuantity: ["Sum of totalQty"]
};
var downtimeAliases = {
	date: ["Date"],
	product: ["Productcode", "Product code"],
	group: ["StopGroup", "Stop group"],
	cause: ["Stop"],
	type: ["StopType", "Stop type"],
	location: ["StopLocation", "Stop Location"],
	note: ["ExtraText", "Extra text"],
	start: ["StopStartTime", "Stop start time"],
	end: ["StopEndTime", "Stop end time"],
	minutes: ["StopDuration(min)", "Stop duration (min) (TTR)"]
};
function normalizeDate(value) {
	const match = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(value.trim());
	if (!match) throw Error("Очаквана дата M/D/YY или M/D/YYYY.");
	const month = Number(match[1]), day = Number(match[2]), year = Number(match[3]) + (match[3].length === 2 ? 2e3 : 0);
	const result = new Date(Date.UTC(year, month - 1, day));
	if (result.getUTCFullYear() !== year || result.getUTCMonth() !== month - 1 || result.getUTCDate() !== day) throw Error("Невалидна календарна дата.");
	return result.toISOString().slice(0, 10);
}
function normalizeNumber(value) {
	const trimmed = value.trim();
	if (!trimmed) throw Error("Липсва числова стойност.");
	const percent = trimmed.endsWith("%");
	const numeric = (percent ? trimmed.slice(0, -1) : trimmed).trim().replace(",", ".");
	if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(numeric)) throw Error("Невалидно число.");
	const result = Number(numeric) / (percent ? 100 : 1);
	if (!Number.isFinite(result)) throw Error("Числото трябва да е крайно.");
	return result;
}
/** Written by public.add_shift: the minutes of a whole shift, without the hour. */
var wholeShift = (r) => r.start === r.end && r.note.startsWith("Смяна");
function timestamp(value) {
	const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(value);
	if (!m || Number(m[4]) > 23 || Number(m[5]) > 59) throw Error("Невалидна времева отметка.");
	normalizeDate(`${Number(m[2])}/${Number(m[3])}/${m[1]}`);
	return value.replace(" ", "T");
}
function parse(text, kind) {
	const parsed = import_papaparse_min.default.parse(text.replace(/^\uFEFF/, ""), { skipEmptyLines: false });
	const rows = parsed.data;
	if (/(?:\r\n|\n|\r)$/.test(text) && rows.at(-1)?.length === 1 && rows.at(-1)?.[0] === "") rows.pop();
	const header = rows.shift()?.map((v) => v.trim());
	if (!header?.length) throw Error("CSV файлът е празен.");
	const report = {
		records: 0,
		blankRows: 0,
		emptyColumns: 0,
		duplicates: 0,
		issues: [],
		rejected: 0
	};
	const problem = (row, field, message, severity = "warning") => report.issues.push({
		row,
		field,
		message,
		severity
	});
	if (parsed.errors.length) throw Error(`Невалиден CSV: ${parsed.errors[0].message}`);
	header.forEach((h, index) => {
		if (!h && rows.every((row) => !row[index]?.trim())) report.emptyColumns++;
		else if (!h) throw Error(`Колона ${index + 1} съдържа данни, но няма име.`);
	});
	const aliases = kind === "oee" ? oeeAliases : downtimeAliases;
	const indices = {};
	for (const [key, names] of Object.entries(aliases)) {
		const matches = header.flatMap((h, i) => names.includes(h) ? [i] : []);
		if (matches.length !== 1) throw Error(`Липсваща или повторена колона: ${names.join(" / ")}`);
		indices[key] = matches[0];
	}
	header.forEach((h, i) => {
		if (h && ![
			"DataOrigin",
			"FactoryId",
			"ShiftName"
		].includes(h) && !Object.values(indices).includes(i)) problem(1, h, "Допълнителна колона: запазена в оригинала, не участва в KPI.");
	});
	const seen = /* @__PURE__ */ new Set();
	const data = [];
	rows.forEach((row, i) => {
		const sourceRow = i + 2;
		if (row.every((value) => !value.trim())) {
			report.blankRows++;
			return;
		}
		const key = JSON.stringify(row.map((value) => value.trim()));
		if (seen.has(key)) {
			report.duplicates++;
			problem(sourceRow, "*", "Дублиран запис: запазен и включен; прегледайте преди импорт.");
		}
		seen.add(key);
		try {
			if (row.length !== header.length) throw Error("Броят на полетата се различава от заглавието.");
			const fields = Object.fromEntries(Object.entries(indices).map(([field, index]) => [field, row[index]?.trim() ?? ""]));
			const date = normalizeDate(fields.date);
			const provenance = header.includes("DataOrigin") ? { provenance: row[header.indexOf("DataOrigin")].trim().toLowerCase() === "synthetic" ? "synthetic" : "unverified" } : {};
			if (header.includes("FactoryId")) provenance.factoryId = row[header.indexOf("FactoryId")].trim();
			if (kind === "oee") {
				const n = Object.fromEntries(Object.entries(fields).filter(([k]) => k !== "date").map(([k, v]) => [k, normalizeNumber(v)]));
				for (const [field, value] of Object.entries(n)) {
					if (value < 0) throw Error(`Отрицателна стойност: ${field}`);
					if ([
						"oee",
						"availability",
						"performance",
						"quality"
					].includes(field) && value > 1) problem(sourceRow, field, `${value * 100}% е над очаквания диапазон; стойността е запазена.`);
				}
				if (![n.goodQuantity, n.totalQuantity].every(Number.isInteger) || n.goodQuantity > n.totalQuantity) throw Error("Невалидни произведени количества.");
				if (Math.abs(n.oee - n.availability * n.performance * n.quality) > 2e-4) problem(sourceRow, "oee", "Записаната ефективност (OEE) се разминава с A × P × Q над толеранса 0.0002.");
				data.push({
					...n,
					date,
					sourceRow,
					...provenance
				});
			} else {
				const minutes = normalizeNumber(fields.minutes);
				if (minutes < 0) throw Error("Отрицателна продължителност.");
				if (![
					"Unplanned",
					"Planned - Included in OEE",
					"Planned - Not included in OEE"
				].includes(fields.type)) throw Error("Непознат тип престой.");
				const start = timestamp(fields.start), end = timestamp(fields.end);
				if (end < start) throw Error("Краят на престоя е преди началото.");
				const delta = (Date.parse(end + "Z") - Date.parse(start + "Z")) / 6e4;
				const byShift = wholeShift({
					start,
					end,
					note: fields.note
				});
				if (Math.abs(delta - minutes) > 1.01 && !byShift) problem(sourceRow, "minutes", "Продължителността се разминава с времевите отметки.");
				if ((!fields.location || fields.location === "-") && !byShift) problem(sourceRow, "location", "Неизвестна машина.");
				if (!fields.note) problem(sourceRow, "note", "Липсва бележка на оператора; записът е запазен.");
				for (const field of [
					"product",
					"group",
					"cause"
				]) if (!fields[field]) throw Error(`Липсва ${field}.`);
				data.push({
					...fields,
					date,
					minutes,
					start,
					end,
					sourceRow,
					...provenance
				});
			}
		} catch (error) {
			report.rejected++;
			problem(sourceRow, "*", error instanceof Error ? error.message : "Невалиден запис.", "error");
		}
	});
	report.records = data.length;
	if (header.includes("DataOrigin")) report.sourceKind = data.length > 0 && data.every((r) => r.provenance === "synthetic") ? "synthetic" : "unverified";
	if (header.includes("FactoryId")) report.factoryIds = [...new Set(data.map((r) => r.factoryId).filter((id) => !!id))];
	return {
		data,
		report
	};
}
var parseOee = (text) => parse(text, "oee");
var parseDowntime = (text) => parse(text, "downtime");
// src/domain/analytics.ts
/** The name pareto() gives to stops without a recorded machine. */
var unknownLocation = "Неизвестно местоположение";
var safeRatio = (a, b) => b > 0 ? a / b : null;
var sum = (rows, get) => rows.reduce((total, row) => total + get(row), 0);
function metrics(rows) {
	const planned = sum(rows, (r) => r.plannedSeconds), operating = sum(rows, (r) => r.goodSeconds + r.slowSeconds);
	const good = sum(rows, (r) => r.goodQuantity), total = sum(rows, (r) => r.totalQuantity);
	return {
		count: rows.length,
		planned,
		operating,
		good,
		total,
		scrap: total - good,
		meanOee: safeRatio(sum(rows, (r) => r.oee), rows.length),
		weightedOee: safeRatio(sum(rows, (r) => r.oee * r.plannedSeconds), planned),
		availability: safeRatio(operating, planned),
		performance: safeRatio(total, sum(rows, (r) => r.idealQuantity)),
		quality: safeRatio(good, total),
		goodPerHour: safeRatio(good, planned / 3600),
		plannedStops: sum(rows, (r) => r.plannedStopSeconds),
		unplannedStops: sum(rows, (r) => r.unplannedStopSeconds),
		unplannedPerHour: safeRatio(sum(rows, (r) => r.unplannedStopSeconds) / 60, planned / 3600)
	};
}
/**
* Where the planned time went, as shares of it, the biggest first: the line
* stood still, ran below its speed, or made pieces that were thrown away.
*/
function losses(rows) {
	const m = metrics(rows);
	const part = (v) => Math.min(1, Math.max(0, v ?? 1));
	if (m.availability === null) return [];
	const a = part(m.availability), p = part(m.performance), q = part(m.quality);
	return [
		{
			kind: "stops",
			share: 1 - a
		},
		{
			kind: "speed",
			share: a * (1 - p)
		},
		{
			kind: "scrap",
			share: a * p * (1 - q)
		}
	].sort((x, y) => y.share - x.share);
}
function pareto(rows, by) {
	const grouped = /* @__PURE__ */ new Map();
	for (const row of rows) {
		const name = row[by] === "-" ? unknownLocation : row[by];
		const entry = grouped.get(name) ?? {
			name,
			minutes: 0,
			count: 0
		};
		entry.minutes += row.minutes;
		entry.count++;
		grouped.set(name, entry);
	}
	const result = [...grouped.values()].sort((a, b) => b.minutes - a.minutes);
	const total = sum(result, (r) => r.minutes);
	let running = 0;
	return result.map((row) => {
		running += row.minutes;
		return {
			...row,
			cumulative: total ? running / total * 100 : 0,
			share: total ? row.minutes / total : 0
		};
	});
}
// src/domain/simulation.ts
var defaultConfig = {
	durationMinutes: 60,
	scrapRate: .02,
	seed: 42,
	machines: [
		{
			id: "extruder",
			name: "Екструзия",
			rate: 48,
			buffer: 80,
			mtbfMinutes: 120,
			repairMinutes: 4
		},
		{
			id: "cutter",
			name: "Рязане",
			rate: 52,
			buffer: 60,
			mtbfMinutes: 100,
			repairMinutes: 3
		},
		{
			id: "hacking",
			name: "Подреждане",
			rate: 44,
			buffer: 100,
			mtbfMinutes: 75,
			repairMinutes: 5
		},
		{
			id: "dryer",
			name: "Сушене",
			rate: 46,
			buffer: 80,
			mtbfMinutes: 180,
			repairMinutes: 6
		},
		{
			id: "kiln",
			name: "Изпичане",
			rate: 48,
			buffer: 60,
			mtbfMinutes: 240,
			repairMinutes: 8
		},
		{
			id: "packaging",
			name: "Опаковане",
			rate: 50,
			buffer: 0,
			mtbfMinutes: 150,
			repairMinutes: 3
		}
	]
};
({ ...structuredClone(defaultConfig) }), defaultConfig.machines.map((m, i) => ({
	...m,
	...m.id === "extruder" ? {
		manufacturer: "HÄNDLE",
		model: "Futura II E 56B/50",
		equipmentMode: "generic"
	} : m.id === "packaging" ? {
		manufacturer: "FANUC",
		model: "M-410iC/185",
		equipmentMode: "generic"
	} : {},
	visual: [
		"extruder",
		"cutter",
		"robot",
		"dryer",
		"kiln",
		"packaging"
	][i]
}));
// src/domain/manual-entry.ts
/** The name kept with the shift: the typed name, else its letter. */
var nameOf = (s) => s.name.trim() || (s.shift ? `Смяна ${s.shift}` : "");
function addDays(date, days) {
	const d = /* @__PURE__ */ new Date(`${date}T00:00:00Z`);
	d.setUTCDate(d.getUTCDate() + days);
	return d.toISOString().slice(0, 10);
}
/** Today by the local clock; toISOString would say yesterday after midnight. */
function today(now = /* @__PURE__ */ new Date()) {
	const two = (n) => String(n).padStart(2, "0");
	return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}
/** The shifts already in a factory's file, newest first, with their names. */
function savedShifts(text) {
	if (!text?.trim()) return [];
	const rows = import_papaparse_min.default.parse(text.replace(/^\uFEFF/, ""), { skipEmptyLines: false }).data;
	const nameColumn = rows[0]?.map((h) => h.trim()).indexOf("ShiftName") ?? -1;
	return parseOee(text).data.map((r) => ({
		...r,
		date: r.date,
		name: nameColumn >= 0 ? (rows[r.sourceRow - 1]?.[nameColumn] ?? "").trim() : "",
		total: r.totalQuantity,
		good: r.goodQuantity,
		oee: r.oee
	})).reverse();
}
var letterOf = (name) => /^Смяна ([ABC])(?: ·|$)/.exec(name)?.[1] ?? "";
/**
* Usual shifts of the last days that nobody entered. The habit comes from the
* factory's own three weeks: a weekday counts when it was worked one or two
* weeks earlier (Monday to Friday while there is no such history), a letter
* when at least half of the worked days have it.
*/
function missingShifts(oee, now = /* @__PURE__ */ new Date(), days = 3) {
	if (!oee?.split(/\r?\n/, 1)[0].includes("ShiftName")) return [];
	const last = addDays(today(now), -1), since = addDays(last, -20);
	const worked = /* @__PURE__ */ new Map();
	let first = last;
	for (const r of savedShifts(oee)) {
		if (r.date < first) first = r.date;
		if (r.date < since || r.date > last) continue;
		worked.set(r.date, (worked.get(r.date) ?? /* @__PURE__ */ new Set()).add(letterOf(r.name)));
	}
	if (worked.size < 2) return [];
	const usual = [
		"A",
		"B",
		"C",
		""
	].filter((l) => [...worked.values()].filter((d) => d.has(l)).length * 2 >= worked.size);
	const missing = [];
	for (let back = days - 1; back >= 0; back--) {
		const date = addDays(last, -back), there = worked.get(date), weekday = (/* @__PURE__ */ new Date(`${date}T00:00:00Z`)).getUTCDay();
		if (date < first || there?.has("")) continue;
		if (!(there || (addDays(date, -7) < first ? weekday > 0 && weekday < 6 : worked.has(addDays(date, -7)) || worked.has(addDays(date, -14))))) continue;
		for (const shift of usual) if (!there?.has(shift) && !(shift === "C" && !back && now.getHours() < 8)) missing.push({
			date,
			shift
		});
	}
	return missing;
}
// src/domain/weekly-summary.ts
var DAY$1 = 864e5;
function day(value) {
	return Date.parse(`${value.slice(0, 10)}T00:00:00Z`);
}
/**
* The last seven days of the loaded data against the seven days before them.
* "Last" means the newest date in the data, not today, so older datasets still
* get a summary; the Monday letter names the last day itself. Reuses the standard indicators; nothing new is calculated.
*/
function weeklySummary(shifts, stops, lastDay) {
	const dates = shifts.map((s) => day(s.date)).filter(Number.isFinite);
	if (!dates.length) return null;
	const end = lastDay ? day(lastDay) : Math.max(...dates);
	const weekStart = end - 6 * DAY$1, previousStart = end - 13 * DAY$1;
	const inRange = (value, from, to) => {
		const d = day(value);
		return d >= from && d <= to;
	};
	const week = shifts.filter((s) => inRange(s.date, weekStart, end));
	const previous = shifts.filter((s) => inRange(s.date, previousStart, weekStart - DAY$1));
	const weekStops = stops.filter((s) => s.type === "Unplanned" && inRange(s.date, weekStart, end));
	const now = metrics(week), before = metrics(previous);
	const topCause = pareto(weekStops, "cause")[0] ?? null;
	const topLocation = pareto(weekStops, "location").find((l) => l.name !== "Неизвестно местоположение") ?? null;
	return {
		from: new Date(weekStart).toISOString().slice(0, 10),
		to: new Date(end).toISOString().slice(0, 10),
		shifts: now.count,
		oee: now.meanOee,
		oeeChange: now.meanOee !== null && before.meanOee !== null && before.count ? now.meanOee - before.meanOee : null,
		good: now.good,
		goodChange: before.count ? now.good - before.good : null,
		unplannedMinutes: weekStops.reduce((total, s) => total + s.minutes, 0),
		topCause,
		topLocation
	};
}
// src/domain/weekly-letter.ts
var DAY = 864e5;
var iso = (ms) => new Date(ms).toISOString().slice(0, 10);
/** The last whole week before `now`, Monday to Sunday. */
function letterWeek(now = /* @__PURE__ */ new Date()) {
	const monday = Date.parse(iso(now.getTime())) - (now.getUTCDay() + 6) % 7 * DAY;
	return {
		from: iso(monday - 7 * DAY),
		to: iso(monday - DAY)
	};
}
var escape = (value) => value.replace(/[&<>"']/g, (c) => ({
	"&": "&amp;",
	"<": "&lt;",
	">": "&gt;",
	"\"": "&quot;",
	"'": "&#39;"
})[c]);
var number = (v, digits = 0) => v.toLocaleString("bg-BG", { maximumFractionDigits: digits });
var percent = (v) => `${number(v * 100, 1)}%`;
var short = (date) => date.split("-").reverse().slice(0, 2).join(".");
var advice = {
	stops: ["Престой", "Започнете от причината, която спира линията най-дълго."],
	speed: ["Бавна работа", "Линията работи под планираната си скорост. Проверете коя машина бави останалите."],
	scrap: ["Брак", "Вижте в кои смени бракът е най-голям."]
};
/** Null when there is nothing worth a letter: two weeks without a single shift. */
function weeklyLetter({ workspace_id, company, oee, stops, week, appUrl }) {
	const all = parseOee(oee).data.filter((s) => s.date <= week.to);
	const shifts = all.filter((s) => s.date >= week.from);
	const recent = iso(Date.parse(week.from) - 7 * DAY);
	if (!all.some((s) => s.date >= recent)) return null;
	const period = `${short(week.from)} – ${short(week.to)}`;
	const address = (page) => escape(`${appUrl}/#${page}?workspace=${workspace_id}`);
	const link = (page, label) => `<p style="margin:24px 0"><a href="${address(page)}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#1f1f21;color:#ffffff;text-decoration:none;font-weight:600">${label}</a></p>`;
	const letter = (subject, body) => ({
		subject: `${company}: ${subject}`,
		html: `<!doctype html><html lang="bg"><meta charset="utf-8"><body style="margin:0;padding:24px;background:#ffffff;color:#1f1f21;font:16px/1.5 system-ui,-apple-system,'Segoe UI',Arial,sans-serif"><div style="max-width:520px;margin:0 auto"><p style="margin:0;color:#55555a">${escape(company)} · ${period}</p>${body}<p style="margin:32px 0 0;padding-top:16px;border-top:1px solid #dddddd;font-size:13px;color:#55555a">Получавате това писмо всеки понеделник, защото сте администратор на фабриката във FactoryMind. Спирате го от <a href="${address("settings")}" style="color:#1f1f21">Настройки → Моят профил</a>.</p></div></body></html>`
	});
	if (!shifts.length) return letter("миналата седмица няма въведени смени", `<h1 style="margin:8px 0 12px;font-size:26px;line-height:1.25">Миналата седмица няма въведени смени</h1><p style="margin:0">Без тях не може да се види къде губи линията. Три числа за смяна са достатъчни.</p>${link("data", "Въведи смяна")}`);
	const s = weeklySummary(all, stops?.trim() ? parseDowntime(stops).data : [], week.to);
	const [worst] = losses(shifts);
	const [name, text] = advice[worst.kind];
	const missing = missingShifts(oee, new Date(Date.parse(week.to) + 1.5 * DAY), 7);
	const change = s.oeeChange === null ? "" : ` (${s.oeeChange > 0 ? "+" : ""}${number(s.oeeChange * 100, 1)} п.п. спрямо предишната седмица)`;
	const row = (label, value) => `<tr><td style="padding:8px 0;border-top:1px solid #dddddd;color:#55555a">${label}</td><td style="padding:8px 0;border-top:1px solid #dddddd;text-align:right;font-weight:600">${value}</td></tr>`;
	const lost = worst.share >= .005;
	return letter(`ефективност ${percent(s.oee ?? 0)} за ${period}`, `<h1 style="margin:8px 0 4px;font-size:26px;line-height:1.25">${lost ? `Най-много губите от: ${name.toLowerCase()}` : "Линията работи почти без загуби"}</h1>
<p style="margin:0 0 20px">${lost ? `${percent(worst.share)} от планираното време. ${text}` : "Няма голяма загуба за изтеклата седмица."}</p>
<table style="width:100%;border-collapse:collapse">
${row("Ефективност", percent(s.oee ?? 0) + change)}
${row("Добра продукция", `${number(s.good)} бр.`)}
${row("Непланиран престой", `${number(shifts.reduce((sum, r) => sum + r.unplannedStopSeconds, 0) / 60)} мин.`)}
${s.topCause ? row("Главна причина", `${escape(s.topCause.name)}, ${number(s.topCause.minutes)} мин.`) : ""}
${row("Въведени смени", String(shifts.length))}
${missing.length ? row("Невъведени смени", missing.map((m) => [short(m.date), nameOf({
		name: "",
		...m
	})].filter(Boolean).join(" ")).join(", ")) : ""}
</table>${link("overview", "Виж подробно")}`);
}
export { letterWeek, weeklyLetter };
