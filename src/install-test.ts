/** The only app log lines. This diagnostic uses generated data exclusively. */
export async function installationTest(check:()=>Promise<boolean>):Promise<void>{
  let passed=false;
  try{passed=await check();}catch{/* Never record SDK errors or request data. */}
  if(passed)console.info('Image Triage install self-test passed');
  else console.error('Image Triage install self-test failed');
}
