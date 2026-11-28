import registry from './playstyle-recipes.json';
import type {PlaystyleCategory} from './playstyles';

export const recipeFor=(category:PlaystyleCategory,version:string,loader:string)=>registry.recipes.find(recipe=>
  recipe.categories.includes(category)&&recipe.minecraft===version&&recipe.loader===loader);

export type PlaystyleRecipe=NonNullable<ReturnType<typeof recipeFor>>;
