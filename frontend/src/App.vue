<script>
export default {};
</script>
<style>
page { height: 100%; background: #09231e; }
button::after { border: none; }
button { margin: 0; padding: 0; border-radius: 0; line-height: inherit; font-size: inherit; }
/* #ifdef H5 */
html, body, #app, uni-app, uni-page, uni-page-wrapper, uni-page-body { min-height: 100%; }
body { margin: 0; background: #e8e9e3; overflow: hidden; }
uni-page-body { height: 100dvh; display: flex; align-items: center; justify-content: center; }
/* #endif */
</style>
