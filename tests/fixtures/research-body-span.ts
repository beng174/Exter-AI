/** Fictional setup-in-progress replay; never imported by product code. */
import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
const value=JSON.parse(execFileSync(process.execPath,['--import','tsx','tests/fixtures/automatic-onboarding-ui.ts'],{encoding:'utf8'}));
value.onboarding.pages=[];value.onboarding.confirmedPages=[];
value.onboarding.steps[1].status='failed';value.onboarding.steps[1].detail='Confirm which Page belongs to this brand.';
value.competitors={competitors:[],suggestions:[]};
writeFileSync('/tmp/research-body-span-fixture.json',JSON.stringify(value));
