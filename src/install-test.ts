/** The only app log lines. This diagnostic uses generated data exclusively. */
export async function installationTest(check:()=>Promise<boolean>):Promise<void>{
  let passed=false;
  try{passed=await check();}catch{/* Never record SDK errors or request data. */}
  if(passed)console.info('ImageBouncer install self-test passed');
  else console.error('ImageBouncer install self-test failed');
}
