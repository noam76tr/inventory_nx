/* A source that cannot be read. The code is shown to the administrator in their language; it never holds an address or a credential. */
'use strict';
class Problem extends Error {}
module.exports = code => new Problem(code);
module.exports.is = error => error instanceof Problem;
