import {test,expect} from '@playwright/test';
test('Lab captures, branches and reproduces a saved circuit', async({page})=>{
  await page.goto('/');
  await page.getByRole('button',{name:/^Fire generator/}).first().click();
  const button=(name:string)=>page.getByRole('button',{name,exact:true}).first();
  await button('Lab').click();
  await button('Run experiment').click();
  await expect(page.getByRole('status').filter({hasText:'Recorded'})).toBeVisible();
  await page.getByLabel('Rewind').fill('40');
  await button('Save checkpoint').click();
  await page.getByLabel('Source multiplier').fill('2');
  await button('Branch with trigger ? +120 ticks').click();
  await expect(page.getByText(/160 ticks/)).toBeVisible();
  await page.reload();
  await button('Lab').click();
  await button('Replay').click();
  await expect(page.getByText('Replay matches saved state and events.')).toBeVisible();
  await button('Compare').click();
  await expect(page.locator('.comparisons article')).toHaveCount(2);
});

test('inspect why an entity grew',async({page})=>{
  await page.goto('/');
  const library=page.getByRole('complementary',{name:'Rune library'});
  for(const n of ['Life generator','Time generator','Output'])
    await library.getByRole('button',{name:new RegExp('^'+n)}).click();
  for(const id of [1,2]){
    await page.getByRole('button',{name:new RegExp('rune-'+id+': Energy out')}).click();
    await page.getByRole('button',{name:/rune-3: Energy in/}).click();
  }
  await page.getByRole('button',{name:'Lab',exact:true}).click();
  await page.getByRole('button',{name:'Run experiment'}).click();
  await page.getByPlaceholder('Search growth, rune or law').fill('growth');
  await page.getByLabel('Effects').selectOption({index:0});
  await expect(page.locator('.lab section article').last()).toContainText('entity-1.growth');
  await page.getByRole('button',{name:/^#/}).first().click();
  await expect(page.locator('.lab section article').last()).toContainText('released');
  await expect(page.locator('.lab section article').last()).toContainText('Quickened growth');
  await page.getByRole('button',{name:'Sweep ?? ? 1? ? 1??'}).click();
  await expect(page.getByText('Recorded 3 run(s).')).toBeVisible();
});
